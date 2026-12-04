import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';

export interface RtmpPushConfig {
  channelId: string;
  rtmpUrl: string;
  streamKey?: string;
  videoBitrateKbps?: number;
  ffmpegPath?: string;
}

export interface RtmpPushStatus {
  channelId: string;
  active: boolean;
  targetUrl?: string;
  bytesSent: number;
  startedAt?: number;
  lastError?: string;
}

interface ActivePush {
  proc: ChildProcessWithoutNullStreams;
  targetUrl: string;
  bytesSent: number;
  startedAt: number;
  lastError?: string;
}

export class RtmpPusher {
  private readonly pushes = new Map<string, ActivePush>();

  async checkFfmpeg(ffmpegPath?: string): Promise<{ available: boolean; version?: string; error?: string }> {
    const bin = (ffmpegPath || 'ffmpeg').trim();
    return new Promise((resolve) => {
      try {
        const proc = spawn(bin, ['-version']);
        let out = '';
        proc.stdout.on('data', (d) => {
          out += String(d);
        });
        proc.on('error', (err) => {
          resolve({ available: false, error: err.message });
        });
        proc.on('close', (code) => {
          if (code === 0) {
            resolve({ available: true, version: out.split('\n')[0]?.trim() });
          } else {
            resolve({ available: false, error: `ffmpeg exited with code ${code}` });
          }
        });
      } catch (error) {
        resolve({ available: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
  }

  start(cfg: RtmpPushConfig, onStatusChange?: (status: RtmpPushStatus) => void): RtmpPushStatus {
    this.stop(cfg.channelId);

    const base = cfg.rtmpUrl.trim().replace(/\/+$/, '');
    const key = cfg.streamKey?.trim();
    const fullUrl = key ? `${base}/${key}` : base;
    const bin = (cfg.ffmpegPath || 'ffmpeg').trim();
    const bitrate = `${cfg.videoBitrateKbps ?? 2500}k`;

    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-re',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-tune',
      'zerolatency',
      '-b:v',
      bitrate,
      '-maxrate',
      bitrate,
      '-bufsize',
      `${(cfg.videoBitrateKbps ?? 2500) * 2}k`,
      '-pix_fmt',
      'yuv420p',
      '-g',
      '60',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ar',
      '44100',
      '-f',
      'flv',
      fullUrl,
    ];

    const proc = spawn(bin, args);
    const entry: ActivePush = {
      proc,
      targetUrl: base,
      bytesSent: 0,
      startedAt: Date.now(),
    };
    this.pushes.set(cfg.channelId, entry);

    proc.stderr.on('data', (chunk) => {
      entry.lastError = String(chunk).trim();
      onStatusChange?.(this.getStatus(cfg.channelId));
    });

    proc.on('error', (err) => {
      entry.lastError = `无法启动 FFmpeg (${bin}): ${err.message}`;
      this.pushes.delete(cfg.channelId);
      onStatusChange?.({
        channelId: cfg.channelId,
        active: false,
        targetUrl: base,
        bytesSent: entry.bytesSent,
        lastError: entry.lastError,
      });
    });

    proc.on('close', () => {
      if (this.pushes.get(cfg.channelId) === entry) {
        this.pushes.delete(cfg.channelId);
        onStatusChange?.({
          channelId: cfg.channelId,
          active: false,
          targetUrl: base,
          bytesSent: entry.bytesSent,
          lastError: entry.lastError,
        });
      }
    });

    return this.getStatus(cfg.channelId);
  }

  writeChunk(channelId: string, chunk: Uint8Array): boolean {
    const entry = this.pushes.get(channelId);
    if (!entry || entry.proc.stdin.destroyed) return false;
    try {
      entry.proc.stdin.write(Buffer.from(chunk));
      entry.bytesSent += chunk.byteLength;
      return true;
    } catch {
      return false;
    }
  }

  stop(channelId: string): RtmpPushStatus {
    const entry = this.pushes.get(channelId);
    if (entry) {
      this.pushes.delete(channelId);
      try {
        entry.proc.stdin.end();
        entry.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    return {
      channelId,
      active: false,
      bytesSent: entry?.bytesSent ?? 0,
    };
  }

  getStatus(channelId: string): RtmpPushStatus {
    const entry = this.pushes.get(channelId);
    if (!entry) {
      return { channelId, active: false, bytesSent: 0 };
    }
    return {
      channelId,
      active: true,
      targetUrl: entry.targetUrl,
      bytesSent: entry.bytesSent,
      startedAt: entry.startedAt,
      lastError: entry.lastError,
    };
  }

  stopAll(): void {
    for (const id of Array.from(this.pushes.keys())) {
      this.stop(id);
    }
  }
}