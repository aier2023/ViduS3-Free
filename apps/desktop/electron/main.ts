import { app, BrowserWindow, ipcMain, Menu, session } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PLATFORM_RULES, type PlatformId } from '@vidus3/interaction-engine';
import { buildDomCollectorScript } from './domCollectorScript.js';
import { ObsController, type ObsConnectionConfig } from './obsController.js';
import { RtmpPusher, type RtmpPushConfig } from './rtmpPusher.js';
import { LocalStageServer } from './stageServer.js';
import { DesktopStore } from './store.js';
import { VirtualCamBridge } from './vcamBridge.js';

function getChannelPartition(channelId: string): string {
  return `persist:vidus3-${channelId}`;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow: BrowserWindow | null = null;
const collectorWindows = new Map<string, BrowserWindow>();
const collectorMediaBlocked = new Map<string, boolean>();
const collectorSessionHooked = new Set<string>();

function safeSendToMain(channel: string, payload: unknown): void {
  try {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send(channel, payload);
    }
  } catch {
    // 窗口关闭瞬间忽略 IPC 发送异常，防止触发主进程未捕获异常
  }
}

process.on('uncaughtException', (err) => {
  console.error('[ViduS3 Main] Uncaught exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[ViduS3 Main] Unhandled rejection:', reason);
});
const stageServer = new LocalStageServer(28990);
const store = new DesktopStore();
const obsController = new ObsController();
const rtmpPusher = new RtmpPusher();
const vcamBridge = new VirtualCamBridge(path.resolve(__dirname, '..'));

const HEAVY_MEDIA_PATTERN = /\.(flv|m3u8|m4s|ts|mp4|webm)(\?|$)|pull-flv|pull-hls|pull-cmaf|\/stage\/stream-|live-video\./i;

function getDefaultAvatarFilePath(): string {
  return path.join(app.getPath('userData'), 'default-avatar-image.txt');
}

function ensureCollectorMediaFilter(channelId: string, partition: string): void {
  if (collectorSessionHooked.has(partition)) return;
  collectorSessionHooked.add(partition);
  const ses = session.fromPartition(partition);
  ses.webRequest.onBeforeRequest((details, callback) => {
    const blocked = collectorMediaBlocked.get(channelId) === true;
    if (blocked && (details.resourceType === 'media' || HEAVY_MEDIA_PATTERN.test(details.url))) {
      callback({ cancel: true });
      return;
    }
    callback({});
  });
}

function computeRecommendedChannels(): {
  cpuCores: number;
  totalMemoryGb: number;
  freeMemoryGb: number;
  recommendedMaxChannels: number;
} {
  const cpuCores = os.cpus().length;
  const totalMemoryGb = Math.round((os.totalmem() / 1024 ** 3) * 10) / 10;
  const freeMemoryGb = Math.round((os.freemem() / 1024 ** 3) * 10) / 10;

  let recommendedMaxChannels = 1;
  if (totalMemoryGb >= 30 && cpuCores >= 12) recommendedMaxChannels = 6;
  else if (totalMemoryGb >= 22 && cpuCores >= 8) recommendedMaxChannels = 4;
  else if (totalMemoryGb >= 14 && cpuCores >= 6) recommendedMaxChannels = 2;

  return { cpuCores, totalMemoryGb, freeMemoryGb, recommendedMaxChannels };
}

function resolvePlatformRoomUrl(platform: PlatformId, roomInput?: string): string {
  const trimmed = (roomInput ?? '').trim();
  const rule = DEFAULT_PLATFORM_RULES[platform] ?? DEFAULT_PLATFORM_RULES.douyin;
  if (!trimmed) return rule.defaultUrl;

  if (/^https?:\/\//i.test(trimmed)) {
    if (platform === 'douyin') {
      const rid = extractRoomIdFromUrl('douyin', trimmed);
      if (rid) return `https://live.douyin.com/${rid}`;
    }
    return trimmed;
  }

  switch (platform) {
    case 'douyin': {
      const m = trimmed.match(/live\.douyin\.com\/(\d{4,20})/);
      const rid = m?.[1] ?? trimmed.replace(/^\/+/, '');
      return `https://live.douyin.com/${rid}`;
    }
    case 'wechat_channels':
      return trimmed.startsWith('http')
        ? trimmed
        : 'https://channels.weixin.qq.com/platform/live/liveBuild';
    case 'bilibili':
      return `https://live.bilibili.com/${trimmed.replace(/^\/+/, '')}`;
    case 'tiktok': {
      const handle = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
      return `https://www.tiktok.com/${handle}/live`;
    }
    case 'kuaishou':
      return `https://live.kuaishou.com/u/${trimmed}`;
    case 'youtube':
      return `https://www.youtube.com/watch?v=${trimmed}`;
    case 'twitch':
      return `https://www.twitch.tv/${trimmed}`;
    default:
      return rule.defaultUrl;
  }
}

function extractRoomIdFromUrl(platform: PlatformId, currentUrl: string): string | null {
  try {
    const parsed = new URL(currentUrl);
    if (platform === 'douyin') {
      const m = parsed.pathname.match(/^\/(\d{4,20})/);
      if (m?.[1]) return m[1];
      const qRid = parsed.searchParams.get('web_rid') || parsed.searchParams.get('room_id');
      return qRid && /^\d{4,24}$/.test(qRid) ? qRid : null;
    }
    if (platform === 'tiktok') {
      const m = parsed.pathname.match(/^\/(@[^/]+)\/live/);
      return m?.[1] ?? null;
    }
    if (platform === 'kuaishou') {
      const m = parsed.pathname.match(/^\/u\/([^/]+)/);
      return m?.[1] ?? null;
    }
    if (platform === 'youtube') {
      return parsed.searchParams.get('v');
    }
    if (platform === 'twitch') {
      const m = parsed.pathname.match(/^\/([^/]+)/);
      return m?.[1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveAppIconPath(): string | undefined {
  const candidates = [
    path.resolve(__dirname, '../build/icon.ico'),
    path.resolve(__dirname, '../build/icon.png'),
    path.resolve(__dirname, '../dist/app-icon.png'),
    path.resolve(__dirname, '../public/app-icon.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function createMainWindow(): void {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1540,
    height: 940,
    minWidth: 1240,
    minHeight: 760,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#090c12',
    title: 'Vidu S3 Studio Free',
    icon: resolveAppIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const [, cWin] of collectorWindows.entries()) {
      try {
        if (!cWin.isDestroyed()) cWin.destroy();
      } catch {
        // ignore
      }
    }
    collectorWindows.clear();
    collectorMediaBlocked.clear();
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers(): void {
  // Window controls (frameless professional titlebar)
  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  // System Metrics
  ipcMain.handle('system:metrics', () => computeRecommendedChannels());

  // Persistent Store & Encrypted Vault
  ipcMain.handle('store:read', () => store.readConfig());
  ipcMain.handle('store:write', (_event, data: unknown) => {
    store.writeConfig(data);
    return { saved: true };
  });
  ipcMain.handle('secret:save', (_event, payload: { key: string; plainValue: string }) => {
    store.saveSecret(payload.key, payload.plainValue);
    return { saved: true };
  });
  ipcMain.handle('secret:read', (_event, key: string) => store.readSecret(key));

  // Stage Server & Lightweight MIT Virtual Camera Bridge
  ipcMain.handle('stage:url', (_event, channelId: string) => stageServer.getStageUrl(channelId));
  ipcMain.on('stage:push-frame', (_event, payload: { channelId: string; base64Jpeg: string }) => {
    if (!payload?.channelId || !payload?.base64Jpeg) return;
    const raw = payload.base64Jpeg.replace(/^data:image\/jpeg;base64,/, '');
    const buf = Buffer.from(raw, 'base64');
    stageServer.pushFrame(payload.channelId, buf);
    vcamBridge.pushFrame(payload.channelId, buf);
  });

  ipcMain.handle('vcam:status', () => vcamBridge.getStatus());
  ipcMain.handle(
    'vcam:start',
    (_event, payload: { channelId: string; width?: number; height?: number; fps?: number }) =>
      vcamBridge.start(payload)
  );
  ipcMain.handle('vcam:stop', () => vcamBridge.stop());
  ipcMain.handle('vcam:register-driver', () => vcamBridge.registerDriver());

  // Embedded <webview> live room resolver
  ipcMain.handle(
    'collector:resolve-room',
    async (
      _event,
      payload: {
        channelId: string;
        platform: PlatformId;
        roomInput?: string;
      }
    ) => {
      const partition = getChannelPartition(payload.channelId);
      session.fromPartition(partition);
      const rule = DEFAULT_PLATFORM_RULES[payload.platform] ?? DEFAULT_PLATFORM_RULES.douyin;
      const url = resolvePlatformRoomUrl(payload.platform, payload.roomInput);
      const script = buildDomCollectorScript(payload.channelId, rule);
      const preloadPath = `file://${path.join(__dirname, 'collectorPreload.cjs').replace(/\\/g, '/')}`;
      return {
        url,
        partition,
        preloadPath,
        script,
        platformName: rule.name,
      };
    }
  );

  // OBS WebSocket v5 Native Controller
  ipcMain.handle('obs:connect', async (_event, cfg: ObsConnectionConfig) => obsController.connect(cfg));
  ipcMain.handle('obs:disconnect', async () => {
    await obsController.disconnect();
    return obsController.getStatus();
  });
  ipcMain.handle('obs:status', async () => obsController.getStatus());
  ipcMain.handle(
    'obs:bind-channel',
    async (
      _event,
      payload: {
        channelId: string;
        channelName: string;
        width: number;
        height: number;
        switchToScene?: boolean;
      }
    ) =>
      obsController.bindChannelScene({
        ...payload,
        stageUrl: stageServer.getStageUrl(payload.channelId),
      })
  );
  ipcMain.handle(
    'obs:toggle-stream',
    async (_event, payload: { start: boolean; rtmpServer?: string; rtmpKey?: string }) =>
      obsController.toggleStream(payload.start, payload.rtmpServer, payload.rtmpKey)
  );
  ipcMain.handle('obs:toggle-vcam', async (_event, start: boolean) =>
    obsController.toggleVirtualCam(start)
  );
  ipcMain.handle('obs:toggle-record', async (_event, start: boolean) =>
    obsController.toggleRecord(start)
  );

  // FFmpeg Direct RTMP Pusher
  ipcMain.handle('rtmp:check-ffmpeg', async (_event, ffmpegPath?: string) =>
    rtmpPusher.checkFfmpeg(ffmpegPath)
  );
  ipcMain.handle('rtmp:start', (_event, cfg: RtmpPushConfig) =>
    rtmpPusher.start(cfg, (status) => {
      safeSendToMain('rtmp:status', status);
    })
  );
  ipcMain.handle('rtmp:stop', (_event, channelId: string) => rtmpPusher.stop(channelId));
  ipcMain.handle('rtmp:status', (_event, channelId: string) => rtmpPusher.getStatus(channelId));
  ipcMain.on('rtmp:chunk', (_event, payload: { channelId: string; chunk: Uint8Array }) => {
    if (payload?.channelId && payload?.chunk) {
      rtmpPusher.writeChunk(payload.channelId, payload.chunk);
    }
  });

  // Default Avatar Image Persistence (stores user's chosen standard default character photo)
  ipcMain.handle('assets:save-default-avatar', (_event, dataUrl: string) => {
    const filePath = getDefaultAvatarFilePath();
    fs.writeFileSync(filePath, dataUrl || '', 'utf8');
    return { saved: true };
  });
  ipcMain.handle('assets:read-default-avatar', () => {
    const filePath = getDefaultAvatarFilePath();
    if (!fs.existsSync(filePath)) return '';
    return fs.readFileSync(filePath, 'utf8');
  });

  // Isolated Per-Channel Live Room Collector (Silent Zero-Video Mode by Default)
  ipcMain.on('collector:event', (_event, payload: Record<string, unknown>) => {
    safeSendToMain('collector:event', payload);
  });

  ipcMain.handle(
    'collector:open',
    async (
      _event,
      payload: {
        channelId: string;
        platform: PlatformId;
        roomInput?: string;
        silent?: boolean;
      }
    ) => {
      const silent = payload.silent !== false;
      const partition = getChannelPartition(payload.channelId);
      ensureCollectorMediaFilter(payload.channelId, partition);
      collectorMediaBlocked.set(payload.channelId, silent);

      const targetUrl = resolvePlatformRoomUrl(payload.platform, payload.roomInput);
      const existing = collectorWindows.get(payload.channelId);
      if (existing && !existing.isDestroyed()) {
        existing.webContents.setAudioMuted(silent);
        if (!silent) {
          existing.show();
          existing.focus();
        } else {
          existing.hide();
        }
        if (payload.roomInput?.trim()) {
          void existing.loadURL(targetUrl).catch(() => {});
        }
        return { opened: true, reused: true, silent, partition, url: targetUrl };
      }

      session.fromPartition(partition);
      const rule = DEFAULT_PLATFORM_RULES[payload.platform] ?? DEFAULT_PLATFORM_RULES.douyin;
      const win = new BrowserWindow({
        width: 1120,
        height: 780,
        show: !silent,
        title: `Vidu S3 直播间画面 [${payload.channelId}] - ${rule.name}`,
        backgroundColor: '#11151d',
        webPreferences: {
          partition,
          preload: path.join(__dirname, 'collectorPreload.cjs'),
          contextIsolation: true,
          nodeIntegration: false,
          backgroundThrottling: false,
        },
      });
      win.setMenuBarVisibility(false);
      win.webContents.setAudioMuted(silent);

      collectorWindows.set(payload.channelId, win);

      const injectAndDetectRoom = () => {
        if (win.isDestroyed() || win.webContents.isDestroyed()) return;
        const currentUrl = win.webContents.getURL();
        const detectedRoomId = extractRoomIdFromUrl(payload.platform, currentUrl);
        if (detectedRoomId) {
          safeSendToMain('collector:room-detected', {
            channelId: payload.channelId,
            platform: payload.platform,
            roomId: detectedRoomId,
            url: currentUrl,
          });
        }
        const script = buildDomCollectorScript(payload.channelId, rule);
        void win.webContents.executeJavaScript(script).catch(() => {});
      };

      win.webContents.on('did-finish-load', injectAndDetectRoom);
      win.webContents.on('did-navigate-in-page', injectAndDetectRoom);
      win.on('closed', () => {
        if (collectorWindows.get(payload.channelId) === win) {
          collectorWindows.delete(payload.channelId);
        }
        collectorMediaBlocked.delete(payload.channelId);
        safeSendToMain('collector:closed', { channelId: payload.channelId });
      });

      void win.loadURL(targetUrl).catch(() => {});
      return { opened: true, reused: false, silent, partition, url: targetUrl };
    }
  );

  ipcMain.handle(
    'collector:set-preview-visible',
    async (_event, payload: { channelId: string; visible: boolean }) => {
      const win = collectorWindows.get(payload.channelId);
      if (!win || win.isDestroyed() || win.webContents.isDestroyed()) {
        return { ok: false, visible: false };
      }
      collectorMediaBlocked.set(payload.channelId, !payload.visible);
      win.webContents.setAudioMuted(!payload.visible);
      if (payload.visible) {
        win.show();
        win.focus();
        win.webContents.reload();
      } else {
        win.hide();
        // Reload lightweight DOM without heavy video stream to free GPU/CPU immediately
        win.webContents.reload();
      }
      return { ok: true, visible: payload.visible };
    }
  );

  ipcMain.handle('collector:close', (_event, channelId: string) => {
    const win = collectorWindows.get(channelId);
    collectorWindows.delete(channelId);
    collectorMediaBlocked.delete(channelId);
    if (win && !win.isDestroyed()) {
      // 使用 destroy() 立即释放采集窗口，避免被网页 beforeunload 卡住导致假死
      win.destroy();
    }
    return { closed: true };
  });
}

if (process.platform === 'win32') {
  // 防止 Windows 上切换页面/视频合成层时出现 Skia GPU 瓦片纯黑块撕裂（256px 横向黑带）与卡顿
  app.commandLine.appendSwitch('disable-gpu-rasterization');
  app.commandLine.appendSwitch('disable-direct-composition-video-overlays');
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
}

app.on('child-process-gone', (_event, details) => {
  console.warn('[ViduS3 Main] child-process-gone:', details.type, details.reason);
  if (details.type === 'GPU' && mainWindow && !mainWindow.isDestroyed()) {
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.invalidate();
      }
    }, 150);
  }
});

app.whenReady().then(async () => {
  await stageServer.start().catch(() => {});
  registerIpcHandlers();
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  rtmpPusher.stopAll();
  void obsController.disconnect();
  stageServer.stop();
  if (process.platform !== 'darwin') app.quit();
});