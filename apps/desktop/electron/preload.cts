import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('vidus3Desktop', {
  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),

  // System Metrics
  getSystemMetrics: () => ipcRenderer.invoke('system:metrics'),

  // Persistent Store & Encrypted Secrets
  readConfig: () => ipcRenderer.invoke('store:read'),
  writeConfig: (data: unknown) => ipcRenderer.invoke('store:write', data),
  saveSecret: (key: string, plainValue: string) =>
    ipcRenderer.invoke('secret:save', { key, plainValue }),
  readSecret: (key: string) => ipcRenderer.invoke('secret:read', key),

  // Stage Output & Built-in MIT Virtual Camera
  getStageUrl: (channelId: string) => ipcRenderer.invoke('stage:url', channelId),
  pushStageFrame: (channelId: string, base64Jpeg: string) =>
    ipcRenderer.send('stage:push-frame', { channelId, base64Jpeg }),
  vcamGetStatus: () => ipcRenderer.invoke('vcam:status'),
  vcamStart: (payload: { channelId: string; width?: number; height?: number; fps?: number }) =>
    ipcRenderer.invoke('vcam:start', payload),
  vcamStop: () => ipcRenderer.invoke('vcam:stop'),
  vcamRegisterDriver: () => ipcRenderer.invoke('vcam:register-driver'),

  // Embedded <webview> live room collector resolver
  resolveEmbeddedCollector: (payload: {
    channelId: string;
    platform: string;
    roomInput?: string;
  }) => ipcRenderer.invoke('collector:resolve-room', payload),

  // OBS WebSocket v5 Native Control
  obsConnect: (cfg: { url: string; password?: string }) => ipcRenderer.invoke('obs:connect', cfg),
  obsDisconnect: () => ipcRenderer.invoke('obs:disconnect'),
  obsGetStatus: () => ipcRenderer.invoke('obs:status'),
  obsBindChannel: (payload: {
    channelId: string;
    channelName: string;
    width: number;
    height: number;
    switchToScene?: boolean;
  }) => ipcRenderer.invoke('obs:bind-channel', payload),
  obsToggleStream: (payload: { start: boolean; rtmpServer?: string; rtmpKey?: string }) =>
    ipcRenderer.invoke('obs:toggle-stream', payload),
  obsToggleVirtualCam: (start: boolean) => ipcRenderer.invoke('obs:toggle-vcam', start),
  obsToggleRecord: (start: boolean) => ipcRenderer.invoke('obs:toggle-record', start),

  // FFmpeg RTMP Direct Push
  checkFfmpeg: (ffmpegPath?: string) => ipcRenderer.invoke('rtmp:check-ffmpeg', ffmpegPath),
  startRtmpPush: (cfg: {
    channelId: string;
    rtmpUrl: string;
    streamKey?: string;
    videoBitrateKbps?: number;
    ffmpegPath?: string;
  }) => ipcRenderer.invoke('rtmp:start', cfg),
  stopRtmpPush: (channelId: string) => ipcRenderer.invoke('rtmp:stop', channelId),
  getRtmpStatus: (channelId: string) => ipcRenderer.invoke('rtmp:status', channelId),
  sendRtmpChunk: (channelId: string, chunk: Uint8Array) =>
    ipcRenderer.send('rtmp:chunk', { channelId, chunk }),
  onRtmpStatus: (listener: (status: Record<string, unknown>) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, data: Record<string, unknown>) =>
      listener(data);
    ipcRenderer.on('rtmp:status', wrapped);
    return () => ipcRenderer.removeListener('rtmp:status', wrapped);
  },

  // Default Avatar Persistence
  saveDefaultAvatar: (dataUrl: string) => ipcRenderer.invoke('assets:save-default-avatar', dataUrl),
  readDefaultAvatar: () => ipcRenderer.invoke('assets:read-default-avatar'),

  // Collector Window & Silent Background Connection
  openCollectorWindow: (payload: {
    channelId: string;
    platform: string;
    roomInput?: string;
    silent?: boolean;
  }) => ipcRenderer.invoke('collector:open', payload),
  setCollectorPreviewVisible: (channelId: string, visible: boolean) =>
    ipcRenderer.invoke('collector:set-preview-visible', { channelId, visible }),
  closeCollectorWindow: (channelId: string) => ipcRenderer.invoke('collector:close', channelId),
  onCollectorEvent: (listener: (event: Record<string, unknown>) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, data: Record<string, unknown>) =>
      listener(data);
    ipcRenderer.on('collector:event', wrapped);
    return () => ipcRenderer.removeListener('collector:event', wrapped);
  },
  onCollectorRoomDetected: (
    listener: (info: { channelId: string; platform: string; roomId: string; url: string }) => void
  ) => {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      data: { channelId: string; platform: string; roomId: string; url: string }
    ) => listener(data);
    ipcRenderer.on('collector:room-detected', wrapped);
    return () => ipcRenderer.removeListener('collector:room-detected', wrapped);
  },
  onCollectorClosed: (listener: (info: { channelId: string }) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, data: { channelId: string }) =>
      listener(data);
    ipcRenderer.on('collector:closed', wrapped);
    return () => ipcRenderer.removeListener('collector:closed', wrapped);
  },
});