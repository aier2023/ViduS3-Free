import http from 'node:http';

const BOUNDARY = 'vidus3frame';

/**
 * Local Multi-Channel Stage & OBS Browser Source Server (127.0.0.1:28990).
 * Each channel gets:
 *   - Browser Source URL: http://127.0.0.1:28990/stage/{channelId}
 *   - MJPEG Frame Stream: http://127.0.0.1:28990/stream/{channelId}.mjpg
 * Works out-of-the-box with OBS Studio, Douyin Live Companion, TikTok LIVE Studio, and vMix,
 * and exposes latest JPEG frames for native DirectShow/CoreMediaIO Virtual Camera drivers.
 */
export class LocalStageServer {
  private server: http.Server | null = null;
  private readonly port: number;
  private latestFrames = new Map<string, Buffer>();
  private subscribers = new Map<string, Set<http.ServerResponse>>();

  constructor(port = 28990) {
    this.port = port;
  }

  getPort(): number {
    return this.port;
  }

  getStageUrl(channelId: string): string {
    return `http://127.0.0.1:${this.port}/stage/${encodeURIComponent(channelId)}`;
  }

  pushFrame(channelId: string, jpegBuffer: Buffer): void {
    this.latestFrames.set(channelId, jpegBuffer);
    const clients = this.subscribers.get(channelId);
    if (!clients || clients.size === 0) return;

    const header = Buffer.from(
      `--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpegBuffer.length}\r\n\r\n`,
      'ascii'
    );
    const footer = Buffer.from('\r\n', 'ascii');
    const packet = Buffer.concat([header, jpegBuffer, footer]);

    for (const res of clients) {
      if (res.writableEnded || res.destroyed) {
        clients.delete(res);
        continue;
      }
      try {
        res.write(packet);
      } catch {
        clients.delete(res);
      }
    }
  }

  start(): Promise<void> {
    if (this.server) return Promise.resolve();
    return new Promise((resolve) => {
      this.server = http.createServer((req, res) => {
        const url = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
        const stageMatch = url.pathname.match(/^\/stage\/([^/]+)$/);
        if (stageMatch) {
          const channelId = decodeURIComponent(stageMatch[1]);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Vidu S3 Stage - ${channelId}</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  img { width: 100%; height: 100%; object-fit: contain; display: block; }
</style>
</head>
<body>
  <img src="/stream/${encodeURIComponent(channelId)}.mjpg" alt="Vidu S3 Live Stage" />
</body>
</html>`);
          return;
        }

        const streamMatch = url.pathname.match(/^\/stream\/([^/]+)\.mjpg$/);
        if (streamMatch) {
          const channelId = decodeURIComponent(streamMatch[1]);
          res.writeHead(200, {
            'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Connection: 'keep-alive',
          });

          let set = this.subscribers.get(channelId);
          if (!set) {
            set = new Set();
            this.subscribers.set(channelId, set);
          }
          set.add(res);

          const existing = this.latestFrames.get(channelId);
          if (existing) {
            this.pushFrame(channelId, existing);
          }

          req.on('close', () => {
            set?.delete(res);
          });
          return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'NOT_FOUND' }));
      });

      this.server.listen(this.port, '127.0.0.1', () => resolve());
      this.server.on('error', () => resolve());
    });
  }

  stop(): void {
    for (const set of this.subscribers.values()) {
      for (const res of set) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
      set.clear();
    }
    this.subscribers.clear();
    this.server?.close();
    this.server = null;
  }
}