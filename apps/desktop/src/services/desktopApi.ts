import { ViduHttpClient, type ViduRegion } from '@vidus3/vidu-sdk';

export interface ObsStatusSnapshot {
  connected: boolean;
  obsVersion?: string;
  streaming: boolean;
  recording: boolean;
  virtualCamActive: boolean;
  currentScene?: string;
  scenes: string[];
  error?: string;
}

export interface RtmpPushStatus {
  channelId: string;
  active: boolean;
  targetUrl?: string;
  bytesSent: number;
  startedAt?: number;
  lastError?: string;
}

export interface VirtualCamStatus {
  active: boolean;
  driverInstalled: boolean;
  driverLicense: 'MIT';
  deviceName: string;
  channelId: string | null;
  width: number;
  height: number;
  fps: number;
  framesSent: number;
  startedAt?: number;
  driverPath?: string;
  mode: 'native-driver' | 'stage-bridge';
  hint: string;
}

export interface EmbeddedCollectorConfig {
  url: string;
  partition: string;
  preloadPath: string;
  script: string;
  platformName: string;
}

export interface DesktopBridge {
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;

  getSystemMetrics: () => Promise<{
    cpuCores: number;
    totalMemoryGb: number;
    freeMemoryGb: number;
    recommendedMaxChannels: number;
  }>;

  readConfig: () => Promise<Record<string, unknown> | null>;
  writeConfig: (data: unknown) => Promise<{ saved: boolean }>;
  saveSecret: (key: string, plainValue: string) => Promise<{ saved: boolean }>;
  readSecret: (key: string) => Promise<string>;

  getStageUrl: (channelId: string) => Promise<string>;
  pushStageFrame: (channelId: string, base64Jpeg: string) => void;
  vcamGetStatus: () => Promise<VirtualCamStatus>;
  vcamStart: (payload: {
    channelId: string;
    width?: number;
    height?: number;
    fps?: number;
  }) => Promise<VirtualCamStatus>;
  vcamStop: () => Promise<VirtualCamStatus>;
  vcamRegisterDriver: () => Promise<{ ok: boolean; message: string; status: VirtualCamStatus }>;
  resolveEmbeddedCollector: (payload: {
    channelId: string;
    platform: string;
    roomInput?: string;
  }) => Promise<EmbeddedCollectorConfig>;

  obsConnect: (cfg: { url: string; password?: string }) => Promise<ObsStatusSnapshot>;
  obsDisconnect: () => Promise<ObsStatusSnapshot>;
  obsGetStatus: () => Promise<ObsStatusSnapshot>;
  obsBindChannel: (payload: {
    channelId: string;
    channelName: string;
    width: number;
    height: number;
    switchToScene?: boolean;
  }) => Promise<{ ok: boolean; sceneName: string; inputName: string; error?: string }>;
  obsToggleStream: (payload: {
    start: boolean;
    rtmpServer?: string;
    rtmpKey?: string;
  }) => Promise<ObsStatusSnapshot>;
  obsToggleVirtualCam: (start: boolean) => Promise<ObsStatusSnapshot>;
  obsToggleRecord: (start: boolean) => Promise<ObsStatusSnapshot>;

  checkFfmpeg: (
    ffmpegPath?: string
  ) => Promise<{ available: boolean; version?: string; error?: string }>;
  startRtmpPush: (cfg: {
    channelId: string;
    rtmpUrl: string;
    streamKey?: string;
    videoBitrateKbps?: number;
    ffmpegPath?: string;
  }) => Promise<RtmpPushStatus>;
  stopRtmpPush: (channelId: string) => Promise<RtmpPushStatus>;
  getRtmpStatus: (channelId: string) => Promise<RtmpPushStatus>;
  sendRtmpChunk: (channelId: string, chunk: Uint8Array) => void;
  onRtmpStatus: (listener: (status: RtmpPushStatus) => void) => () => void;

  saveDefaultAvatar: (dataUrl: string) => Promise<{ saved: boolean }>;
  readDefaultAvatar: () => Promise<string>;

  openCollectorWindow: (payload: {
    channelId: string;
    platform: string;
    roomInput?: string;
    silent?: boolean;
  }) => Promise<{ opened: boolean; reused: boolean; silent?: boolean; partition?: string; url?: string }>;
  setCollectorPreviewVisible: (
    channelId: string,
    visible: boolean
  ) => Promise<{ ok: boolean; visible: boolean }>;
  closeCollectorWindow: (channelId: string) => Promise<{ closed: boolean }>;
  onCollectorEvent: (listener: (event: Record<string, unknown>) => void) => () => void;
  onCollectorRoomDetected: (
    listener: (info: { channelId: string; platform: string; roomId: string; url: string }) => void
  ) => () => void;
  onCollectorClosed: (listener: (info: { channelId: string }) => void) => () => void;
}

declare global {
  interface Window {
    vidus3Desktop?: DesktopBridge;
  }
}

export function getDesktopBridge(): DesktopBridge | undefined {
  return window.vidus3Desktop;
}

export function createChannelHttpClient(params: {
  region: ViduRegion;
  apiKey: string;
}): ViduHttpClient {
  return new ViduHttpClient({
    region: params.region,
    apiKey: params.apiKey,
    fetchImpl: globalThis.fetch.bind(globalThis),
  });
}