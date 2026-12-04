import {
  OFFICIAL_PRICING,
  ViduControlSocket,
  ViduHttpClient,
  getProviderCapabilities,
  type AvatarResolution,
  type CommandResultEvent,
  type ControlSocketState,
  type EditingResolution,
  type LiveSessionInfo,
  type ModerationLevel,
  type PromptOperationImage,
  type RtcJoinInfo,
  type SessionUpdatePayload,
  type ViduProductMode,
  type ViduRegion,
  type VoiceModelProvider,
} from '@vidus3/vidu-sdk';
import {
  ChannelInteractionEngine,
  createDefaultEngineConfig,
  type InteractionEngineConfig,
  type NormalizedEvent,
} from '@vidus3/interaction-engine';
import { createChannelHttpClient, getDesktopBridge } from './desktopApi';
import { resolveValidVoice } from '../data/officialCatalog';

const ALIRTC_SDK_URL =
  'https://g.alicdn.com/apsara-media-box/imp-web-rtc/7.1.9/aliyun-rtc-sdk.js';

let aliRtcLoaderPromise: Promise<unknown> | null = null;

export function loadAliRtcSdk(): Promise<unknown> {
  const win = window as unknown as Record<string, unknown>;
  if (win.DingRTC || win.AliRtcEngine) {
    return Promise.resolve(win.DingRTC ?? win.AliRtcEngine);
  }
  if (!aliRtcLoaderPromise) {
    aliRtcLoaderPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = ALIRTC_SDK_URL;
      script.async = true;
      script.onload = () => resolve(win.DingRTC ?? win.AliRtcEngine ?? true);
      script.onerror = () => reject(new Error(`无法加载 AliRTC SDK (${ALIRTC_SDK_URL})`));
      document.head.appendChild(script);
    });
  }
  return aliRtcLoaderPromise;
}

export interface ChannelStartParams {
  channelId: string;
  productMode: ViduProductMode;
  region: ViduRegion;
  apiKey: string;
  voiceProvider: VoiceModelProvider;
  resolution: AvatarResolution;
  editingResolution?: EditingResolution;
  moderation?: ModerationLevel;
  avatarId?: string;
  avatarImageUri?: string;
  voice?: string;
  persona: string;
  enableIdleMotion?: boolean;
  actionLibraryId?: string;
  knowledgeBaseId?: string;
  memoryUserId?: string;
  enableRecording?: boolean;
  editingPrompt: string;
  editingImages?: string[];
  editingEnhance?: boolean;
  localInputStream?: MediaStream | null;
  videoContainer?: HTMLElement | null;
}

export interface ChannelRuntimeSnapshot {
  channelId: string;
  liveId: string | null;
  sessionCreated: boolean;
  controlState: ControlSocketState;
  mediaReady: boolean;
  rtcJoined: boolean;
  editingPending: boolean;
  promptOpPending?: boolean;
  avatarSpeaking?: boolean;
  stagePushing: boolean;
  rtmpActive: boolean;
  lastError: string | null;
  officialBilling?: { billedSeconds: number; creditsCost: number };
  lastTranscription?: { role: 'user' | 'avatar'; text: string };
  interactionStats?: {
    dispatchedCount: number;
    blockedCount: number;
    queueLength: number;
    lastDispatchedText?: string;
    lastDispatchedAt?: number;
    lastDropReason?: string;
  };
}

interface AliRtcEngineLike {
  on?(event: string, handler: (...args: unknown[]) => void): void;
  joinChannel?(authInfo: Record<string, unknown>, userName?: string): Promise<void>;
  subscribe?(uid: string, mediaType?: string): Promise<unknown>;
  publish?(tracks: unknown[]): Promise<void>;
  setRemoteViewConfig?(element: HTMLElement | string | null, uid: string, streamType?: number): void;
  setAutoSubscribe?(autoSubAudio: boolean, autoSubVideo: boolean): void;
  setDefaultSubscribeAllRemoteAudioStreams?(sub: boolean): void;
  setDefaultSubscribeAllRemoteVideoStreams?(sub: boolean): void;
  subscribeAllRemoteAudioStreams?(sub: boolean): void;
  subscribeAllRemoteVideoStreams?(sub: boolean): void;
  getUserList?(): Array<{ userId?: string; uid?: string } | string>;
  leaveChannel?(): Promise<void>;
  destroy?(): void;
}

export class ChannelRuntime {
  private readonly channelId: string;
  private http: ViduHttpClient | null = null;
  private ws: ViduControlSocket | null = null;
  private rtcEngine: AliRtcEngineLike | null = null;
  private engine: ChannelInteractionEngine;
  private dispatchTimer: ReturnType<typeof setInterval> | null = null;
  private lastSpeechDispatchedAt = 0;
  private avatarSpeakingUntil = 0;
  private lastAvatarTranscriptionAt = 0;
  private renewTimer: ReturnType<typeof setTimeout> | null = null;
  private stageFrameTimer: ReturnType<typeof setTimeout> | null = null;
  private stageFrameBusy = false;
  private stagePumpActive = false;
  private mediaRecorder: MediaRecorder | null = null;
  private stageCanvas: HTMLCanvasElement | null = null;
  private remoteVideoEl: HTMLVideoElement | null = null;
  private boundRemoteUid: string | null = null;
  private lastParams: ChannelStartParams | null = null;
  private onSnapshot: (snap: ChannelRuntimeSnapshot) => void;
  private snapshot: ChannelRuntimeSnapshot;

  constructor(channelId: string, onSnapshot: (snap: ChannelRuntimeSnapshot) => void) {
    this.channelId = channelId;
    this.onSnapshot = onSnapshot;
    this.engine = new ChannelInteractionEngine(createDefaultEngineConfig(channelId));
    this.snapshot = {
      channelId,
      liveId: null,
      sessionCreated: false,
      controlState: 'idle',
      mediaReady: false,
      rtcJoined: false,
      editingPending: false,
      stagePushing: false,
      rtmpActive: false,
      lastError: null,
    };
  }

  getSnapshot(): ChannelRuntimeSnapshot {
    return { ...this.snapshot };
  }

  /**
   * 切换导航页签返回直播间时，将仍在播放中的远端 <video> 无缝重新挂载到新的舞台 DOM 容器中
   */
  attachVideoContainer(container: HTMLElement | null): void {
    if (!container || !this.remoteVideoEl) return;
    if (this.remoteVideoEl.parentElement !== container) {
      container.innerHTML = '';
      container.appendChild(this.remoteVideoEl);
      this.remoteVideoEl.play().catch(() => {});
    }
    this.startStageFramePump(container);
  }

  private emitSnapshot(patch: Partial<ChannelRuntimeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onSnapshot({ ...this.snapshot });
  }

  updateInteractionConfig(patch: Partial<InteractionEngineConfig>): void {
    this.engine.updateConfig(patch);
  }

  checkModeration(user: string, text: string): { blocked: boolean; reason?: string } {
    if (this.engine.isUserBlocked(user)) {
      return { blocked: true, reason: `BLOCKED_USER:${user}` };
    }
    const matched = this.engine.matchBlockWord(text) ?? this.engine.matchBlockWord(user);
    if (matched) {
      return { blocked: true, reason: `BLOCKED_WORD:${matched}` };
    }
    return { blocked: false };
  }

  ingestCollectorEvent(event: NormalizedEvent): { accepted: boolean; reason?: string } {
    const res = this.engine.ingest(event);
    const prev = this.snapshot.interactionStats ?? {
      dispatchedCount: 0,
      blockedCount: 0,
      queueLength: 0,
    };
    const isBlocked =
      !res.accepted &&
      Boolean(res.reason?.startsWith('BLOCKED_WORD:') || res.reason?.startsWith('BLOCKED_USER:'));
    this.emitSnapshot({
      interactionStats: {
        ...prev,
        blockedCount: prev.blockedCount + (isBlocked ? 1 : 0),
        queueLength: this.engine.getQueueLength(),
        lastDropReason: res.accepted ? prev.lastDropReason : res.reason,
      },
    });
    if (res.accepted && this.ws?.getState() === 'ready' && this.lastParams?.productMode === 'avatar') {
      this.dispatchPendingInteraction(this.lastParams);
    }
    return res;
  }

  async start(params: ChannelStartParams): Promise<void> {
    this.lastParams = params;
    const startCaps = getProviderCapabilities(params.region, params.voiceProvider);
    this.engine.updateConfig({
      preferTtsOnly: !startCaps.supportsTextMsg && !startCaps.supportsTextDialog && startCaps.supportsTextTts,
    });
    this.engine.resetRuntimeState(Date.now());
    this.lastSpeechDispatchedAt = 0;
    this.avatarSpeakingUntil = 0;
    this.lastAvatarTranscriptionAt = 0;
    this.emitSnapshot({
      liveId: null,
      sessionCreated: false,
      controlState: 'connecting',
      mediaReady: false,
      rtcJoined: false,
      editingPending: false,
      promptOpPending: false,
      avatarSpeaking: false,
      lastError: null,
      officialBilling: undefined,
      interactionStats: {
        dispatchedCount: 0,
        blockedCount: 0,
        queueLength: 0,
      },
    });

    const http = new ViduHttpClient({
      region: params.region,
      apiKey: params.apiKey,
      fetchImpl: globalThis.fetch.bind(globalThis),
    });
    this.http = http;

    let liveId = '';
    let clientSecret = '';
    let rtcInfo: RtcJoinInfo | undefined;

    if (params.productMode === 'avatar') {
      const resolvedVoice = resolveValidVoice(params.voice, params.voiceProvider);
      const resolvedAvatarImageUri =
        params.avatarImageUri && !params.avatarId
          ? await this.normalizePromptImageUri(params.avatarImageUri)
          : undefined;
      const resp = await http.createAvatarSession({
        model: 'vidu-s3',
        resolution: params.resolution,
        call_mode: 'video',
        rtc: { provider: 'artc' },
        voice_model: { provider: params.voiceProvider },
        enable_recording: Boolean(params.enableRecording),
        avatar: {
          persona: params.persona,
          ...(params.avatarId ? { id: params.avatarId } : {}),
          ...(resolvedAvatarImageUri ? { image_uri: resolvedAvatarImageUri } : {}),
          ...(resolvedVoice ? { voice: resolvedVoice } : {}),
        },
        ...(params.enableIdleMotion ? { idle_motion: { enabled: true, source: 'default' } } : {}),
        ...(params.actionLibraryId
          ? { action: { enabled: true, library_id: params.actionLibraryId } }
          : {}),
        ...(params.knowledgeBaseId
          ? {
              knowledge_retrieval: {
                enabled: true,
                provider: 'vidu',
                knowledge_base_id: params.knowledgeBaseId,
              },
            }
          : {}),
        ...(params.memoryUserId
          ? {
              memory_retrieval: {
                enabled: true,
                provider: 'vidu',
                user_id: params.memoryUserId,
                enable_write: true,
              },
            }
          : {}),
      });
      liveId = resp.live.id;
      clientSecret = resp.client_secret;
      rtcInfo = resp.rtc;
    } else {
      const normalizedImages = await Promise.all(
        (params.editingImages ?? []).filter(Boolean).map((img) => this.normalizePromptImageUri(img))
      );
      const resp = await http.createEditingSession({
        model: 'vidu-s3',
        prompt: params.editingPrompt,
        images: normalizedImages,
        enhance: params.editingEnhance ?? true,
        resolution: params.editingResolution ?? '720p',
        moderation: params.moderation ?? 'strict',
        managed_rtc: { provider: 'artc' },
      });
      liveId = resp.live.id;
      clientSecret = resp.client_secret;
      rtcInfo = resp.rtc;
    }

    this.emitSnapshot({ liveId, sessionCreated: true });

    try {
      const ws = new ViduControlSocket({
        region: params.region,
        liveId,
        clientSecret,
        onStateChange: (state) => {
          this.emitSnapshot({ controlState: state });
        },
        onTranscription: (t) => {
          const now = Date.now();
          if (t.role === 'avatar') {
            this.lastAvatarTranscriptionAt = now;
            // 主播持续输出字幕/语音时动态顺延说话锁定窗口，确保说完整句前不被新弹幕打断
            this.avatarSpeakingUntil = Math.max(this.avatarSpeakingUntil, now + 2800);
            this.emitSnapshot({
              avatarSpeaking: true,
              lastTranscription: { role: t.role, text: t.text },
            });
          } else {
            this.emitSnapshot({ lastTranscription: { role: t.role, text: t.text } });
          }
        },
        onCommandResult: (ev: CommandResultEvent) => {
          if (ev.source === 'editing') {
            this.emitSnapshot({ editingPending: false });
          }
          if (ev.success === false) {
            this.emitSnapshot({
              lastError: `指令 ${ev.source} 执行失败: ${ev.message || ev.code || 'unknown'}`,
            });
          }
        },
        onError: (err) => {
          this.emitSnapshot({ lastError: err.message });
        },
      });
      this.ws = ws;
      ws.connect();

      await this.waitForWsReady(25_000);

      if (rtcInfo && params.videoContainer) {
        await this.joinAliRtc(rtcInfo, params.videoContainer, params.localInputStream);
      }

      this.startStageFramePump(params.videoContainer ?? null);
      this.startInteractionDispatchLoop(params);
      this.scheduleAutoRenewal();
    } catch (startupError) {
      // 防积分泄漏保护：WS 或 RTC 任一步骤失败时，立刻挂断云端会话停止计费
      const msg = startupError instanceof Error ? startupError.message : String(startupError);
      await this.stop().catch(() => {});
      this.emitSnapshot({ lastError: `开播失败（已自动挂断防扣费）: ${msg}` });
      throw new Error(`开播失败（已自动挂断防扣费）: ${msg}`);
    }
  }

  private async waitForWsReady(timeoutMs: number): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const state = this.ws?.getState();
      if (state === 'ready') return;
      if (state === 'closed') {
        throw new Error(this.snapshot.lastError || 'WS 控制连接未能进入就绪状态');
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error('等待 Vidu S3 WS 初始化超时');
  }

  private async joinAliRtc(
    rtc: RtcJoinInfo,
    container: HTMLElement,
    localInputStream?: MediaStream | null
  ): Promise<void> {
    await loadAliRtcSdk();
    const win = window as unknown as Record<string, unknown>;
    const DingRTC = win.DingRTC as
      | { createClient?: () => AliRtcEngineLike; createCustomVideoTrack?: (opts: unknown) => Promise<unknown> }
      | undefined;
    const AliRtcEngine = win.AliRtcEngine as { getInstance?: () => AliRtcEngineLike } | undefined;

    const engine = AliRtcEngine?.getInstance?.() ?? DingRTC?.createClient?.() ?? null;
    if (!engine || !engine.joinChannel) {
      throw new Error('AliRTC SDK 未检测到有效客户端实例，请检查网络或刷新重试');
    }

    let appId = String(rtc.app_id ?? '');
    let channelId = String(rtc.channel_id ?? rtc.room_id ?? '');
    let userId = String(rtc.user_id ?? '');
    let token = String(rtc.token ?? '');
    let nonce = typeof rtc.nonce === 'string' ? rtc.nonce : '';
    const rawTs = rtc.timestamp ?? rtc.token_expire_at;
    let timestamp =
      rawTs !== undefined && rawTs !== null && Number.isFinite(Number(rawTs))
        ? Number(rawTs)
        : Math.floor(Date.now() / 1000) + 3600;

    // Vidu S3 平台返回的 rtc.token 通常是 Base64 编码的 AliRTC AuthInfo JSON
    // ({ appid, channelid, userid, nonce, timestamp, token })，必须解包取出内层 hex token
    // 否则直接传入会导致 AliRTC 信令握手失败 (Signaling connect failed)
    if (token && !/^[0-9a-f]{32,}$/i.test(token)) {
      try {
        const decoded = JSON.parse(window.atob(token)) as {
          appid?: string;
          appId?: string;
          channelid?: string;
          channelId?: string;
          userid?: string;
          userId?: string;
          nonce?: string;
          timestamp?: number | string;
          token?: string;
        };
        if (decoded && typeof decoded.token === 'string' && decoded.token.length > 0) {
          token = decoded.token;
          appId = decoded.appid ?? decoded.appId ?? appId;
          channelId = decoded.channelid ?? decoded.channelId ?? channelId;
          userId = decoded.userid ?? decoded.userId ?? userId;
          if (typeof decoded.nonce === 'string') nonce = decoded.nonce;
          if (decoded.timestamp !== undefined && Number.isFinite(Number(decoded.timestamp))) {
            timestamp = Number(decoded.timestamp);
          }
        }
      } catch {
        // 非 Base64 JSON 时按原始 token 继续使用
      }
    }

    if (!appId || !channelId || !userId || !token) {
      throw new Error(
        `RTC 凭证不完整 (appId=${Boolean(appId)}, channelId=${Boolean(channelId)}, userId=${Boolean(userId)}, token=${Boolean(token)})`
      );
    }

    this.rtcEngine = engine;
    engine.setAutoSubscribe?.(true, true);
    engine.setDefaultSubscribeAllRemoteAudioStreams?.(true);
    engine.setDefaultSubscribeAllRemoteVideoStreams?.(true);
    engine.subscribeAllRemoteAudioStreams?.(true);
    engine.subscribeAllRemoteVideoStreams?.(true);

    // 准备专属 <video> 标签承载远端数字人画面
    let remoteVideo = container.querySelector('video[data-vidu-remote="1"]') as HTMLVideoElement | null;
    if (!remoteVideo) {
      container.innerHTML = '';
      remoteVideo = document.createElement('video');
      remoteVideo.dataset.viduRemote = '1';
      remoteVideo.autoplay = true;
      remoteVideo.playsInline = true;
      remoteVideo.muted = false;
      remoteVideo.style.width = '100%';
      remoteVideo.style.height = '100%';
      remoteVideo.style.objectFit = 'cover';
      remoteVideo.style.background = '#000';
      container.appendChild(remoteVideo);
    }
    this.remoteVideoEl = remoteVideo;
    this.boundRemoteUid = null;

    const markVideoReady = () => {
      if (!this.snapshot.mediaReady && remoteVideo && (remoteVideo.videoWidth > 0 || remoteVideo.readyState >= 2)) {
        this.emitSnapshot({ mediaReady: true, lastError: null });
      }
    };
    remoteVideo.onplaying = markVideoReady;
    remoteVideo.onloadeddata = markVideoReady;
    remoteVideo.oncanplay = markVideoReady;

    const bindRemoteUserVideo = (uid: string, forceRebind = false) => {
      if (!uid || uid === userId || !remoteVideo) return;
      try {
        const needsBind = forceRebind || this.boundRemoteUid !== uid || remoteVideo.videoWidth === 0;
        if (needsBind) {
          this.boundRemoteUid = uid;
          // AliRTC 7.1.9 签名：setRemoteViewConfig(element, userId, streamType=1)
          engine.setRemoteViewConfig?.(remoteVideo, uid, 1);
        }
        remoteVideo.play().catch(() => {});
        if (remoteVideo.videoWidth > 0 || remoteVideo.readyState >= 2) {
          this.emitSnapshot({ mediaReady: true, lastError: null });
        }
      } catch (err) {
        this.emitSnapshot({ lastError: `绑定远端视频画面失败: ${String(err)}` });
      }
    };

    // AliRTC 7.x 事件监听
    engine.on?.('remoteUserOnLineNotify', (uid: unknown) => {
      bindRemoteUserVideo(String(uid ?? ''), false);
    });
    engine.on?.('remoteTrackAvailableNotify', (uid: unknown) => {
      bindRemoteUserVideo(String(uid ?? ''), true);
    });
    engine.on?.('videoSubscribeStateChanged', (uid: unknown, _oldState: unknown, newState: unknown) => {
      if (Number(newState) === 3 || String(newState).toLowerCase().includes('subscribed')) {
        bindRemoteUserVideo(String(uid ?? ''), true);
      }
    });
    engine.on?.('remoteVideoAutoPlayFail', () => {
      if (remoteVideo) {
        remoteVideo.muted = false;
        remoteVideo.play().catch(() => {});
      }
    });
    // 兼容 DingRTC 风格事件
    engine.on?.('user-published', async (user: unknown, mediaType: unknown) => {
      const uid = typeof user === 'string' ? user : String((user as { userId?: string })?.userId ?? '');
      if (!uid) return;
      try {
        const track = await engine.subscribe?.(uid, String(mediaType ?? 'video'));
        if (track && typeof (track as { play?: (el: HTMLElement) => void }).play === 'function') {
          (track as { play: (el: HTMLElement) => void }).play(container);
          this.emitSnapshot({ mediaReady: true, lastError: null });
        } else {
          bindRemoteUserVideo(uid);
        }
      } catch (err) {
        this.emitSnapshot({ lastError: `订阅远端流失败: ${String(err)}` });
      }
    });

    await engine.joinChannel(
      {
        appId,
        channelId,
        userId,
        token,
        timestamp,
        nonce,
        ...(Array.isArray(rtc.gslb) && rtc.gslb.length > 0 ? { gslb: rtc.gslb } : {}),
      },
      userId
    );
    this.emitSnapshot({ rtcJoined: true });

    // 入会后主动扫描已在线远端数字人流，防止事件早于监听触发导致漏绑画面
    const scanRemoteUsers = () => {
      const list = engine.getUserList?.() ?? [];
      for (const item of list) {
        const uid =
          typeof item === 'string'
            ? item
            : String(item?.userId ?? item?.uid ?? '');
        if (uid && uid !== userId) {
          bindRemoteUserVideo(uid);
        }
      }
    };
    scanRemoteUsers();
    let retries = 0;
    const scanTimer = setInterval(() => {
      retries += 1;
      if (this.snapshot.mediaReady || !this.rtcEngine || retries > 12) {
        clearInterval(scanTimer);
        return;
      }
      scanRemoteUsers();
    }, 1200);

    // Publish local camera/screen stream in Editing mode if provided
    if (localInputStream && DingRTC?.createCustomVideoTrack && engine.publish) {
      const videoTrack = localInputStream.getVideoTracks()[0];
      if (videoTrack) {
        try {
          const customTrack = await DingRTC.createCustomVideoTrack({
            mediaStreamTrack: videoTrack,
          });
          await engine.publish([customTrack]);
        } catch (pubErr) {
          this.emitSnapshot({ lastError: `本地视频推流至 RTC 失败: ${String(pubErr)}` });
        }
      }
    }
  }

  /**
   * Pumps real frames from the channel's active `<video>` element to Electron's
   * LocalStageServer asynchronously via `canvas.toBlob` (off main JS thread) with
   * backpressure guard so UI never stutters or freezes.
   */
  private startStageFramePump(container: HTMLElement | null): void {
    this.stopStageFramePump();
    const bridge = getDesktopBridge();
    if (!container || !bridge) return;

    this.stageCanvas = document.createElement('canvas');
    this.stagePumpActive = true;
    this.stageFrameBusy = false;

    const tick = () => {
      if (!this.stagePumpActive) return;
      if (this.stageFrameBusy) {
        this.stageFrameTimer = setTimeout(tick, 90);
        return;
      }
      const video = this.remoteVideoEl ?? container.querySelector('video');
      const canvas = this.stageCanvas;
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        this.stageFrameTimer = setTimeout(tick, 150);
        return;
      }
      const targetW = Math.min(540, video.videoWidth);
      const targetH = Math.round((targetW / video.videoWidth) * video.videoHeight);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        this.stageFrameTimer = setTimeout(tick, 150);
        return;
      }
      ctx.drawImage(video, 0, 0, targetW, targetH);
      this.stageFrameBusy = true;
      canvas.toBlob(
        (blob) => {
          if (!blob || !this.stagePumpActive) {
            this.stageFrameBusy = false;
            if (this.stagePumpActive) this.stageFrameTimer = setTimeout(tick, 90);
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            this.stageFrameBusy = false;
            if (this.stagePumpActive && typeof reader.result === 'string') {
              bridge.pushStageFrame(this.channelId, reader.result);
              if (!this.snapshot.stagePushing) {
                this.emitSnapshot({ stagePushing: true });
              }
            }
            if (this.stagePumpActive) {
              this.stageFrameTimer = setTimeout(tick, 90);
            }
          };
          reader.onerror = () => {
            this.stageFrameBusy = false;
            if (this.stagePumpActive) this.stageFrameTimer = setTimeout(tick, 120);
          };
          reader.readAsDataURL(blob);
        },
        'image/jpeg',
        0.68
      );
    };

    this.stageFrameTimer = setTimeout(tick, 120);
  }

  private stopStageFramePump(): void {
    this.stagePumpActive = false;
    this.stageFrameBusy = false;
    if (this.stageFrameTimer) {
      clearTimeout(this.stageFrameTimer);
      this.stageFrameTimer = null;
    }
    this.stageCanvas = null;
    if (this.snapshot.stagePushing) {
      this.emitSnapshot({ stagePushing: false });
    }
  }

  /**
   * Captures the live video element's MediaStream and pipes WebM chunks into
   * Electron's FFmpeg RTMP pusher.
   */
  async startDirectRtmp(
    container: HTMLElement | null,
    cfg: { rtmpUrl: string; streamKey?: string; videoBitrateKbps?: number; ffmpegPath?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    const bridge = getDesktopBridge();
    if (!bridge) return { ok: false, error: '仅桌面端支持 RTMP 直推' };
    const video = container?.querySelector('video') as
      | (HTMLVideoElement & { captureStream?: () => MediaStream })
      | null;
    if (!video || typeof video.captureStream !== 'function') {
      return { ok: false, error: '当前频道尚未收到实时视频流，请先开播后再启动 RTMP 直推' };
    }

    const res = await bridge.startRtmpPush({
      channelId: this.channelId,
      ...cfg,
    });
    if (!res.active) {
      return { ok: false, error: res.lastError || '启动 FFmpeg 失败' };
    }

    const stream = video.captureStream();
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: (cfg.videoBitrateKbps ?? 2500) * 1000,
    });
    recorder.ondataavailable = async (ev) => {
      if (ev.data && ev.data.size > 0) {
        const buf = new Uint8Array(await ev.data.arrayBuffer());
        bridge.sendRtmpChunk(this.channelId, buf);
      }
    };
    recorder.start(400);
    this.mediaRecorder = recorder;
    this.emitSnapshot({ rtmpActive: true });
    return { ok: true };
  }

  async stopDirectRtmp(): Promise<void> {
    if (this.mediaRecorder) {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
      this.mediaRecorder = null;
    }
    await getDesktopBridge()?.stopRtmpPush(this.channelId);
    this.emitSnapshot({ rtmpActive: false });
  }

  private isAvatarBusySpeaking(now: number): boolean {
    if (now < this.avatarSpeakingUntil) return true;
    if (this.lastAvatarTranscriptionAt > 0 && now - this.lastAvatarTranscriptionAt < 2600) {
      return true;
    }
    return false;
  }

  private markAvatarSpeaking(text: string, now = Date.now()): void {
    // 按语速约 4~5 字/秒估算最短口播保护窗，实际说话期间还会由 onTranscription 持续顺延
    const estMs = Math.max(4500, Math.min(20000, text.length * 230 + 2400));
    this.lastSpeechDispatchedAt = now;
    this.avatarSpeakingUntil = Math.max(this.avatarSpeakingUntil, now + estMs);
    this.emitSnapshot({ avatarSpeaking: true });
  }

  private dispatchPendingInteraction(params: ChannelStartParams): void {
    if (!this.ws || this.ws.getState() !== 'ready') return;
    if (params.productMode !== 'avatar') return;
    const caps = getProviderCapabilities(params.region, params.voiceProvider);
    const now = Date.now();
    const minGap = Math.max(1200, this.engine.getConfig().minGapMs ?? 3200);
    const speaking = this.isAvatarBusySpeaking(now);
    if (!speaking && this.snapshot.avatarSpeaking) {
      this.emitSnapshot({ avatarSpeaking: false });
    }
    // 严格遵守“数字人把话说完再回答下一个问题”：说话期间绝不拉取并下发新的弹幕语音回复
    if (speaking) {
      return;
    }
    if (this.engine.getQueueLength() > 0 && now - this.lastSpeechDispatchedAt < minGap) {
      return;
    }
    const action = this.engine.pollNext(now);
    if (!action) return;

    try {
      if (action.kind === 'text_action') {
        void this.ws.sendTextAction(action.content).catch(() => {});
      } else {
        // 弹幕/礼物排队回复不主动打断当前数字人语音（只有人工「立即打断」或「语音输入」允许打断）
        if (action.kind === 'text_tts' && caps.supportsTextTts) {
          this.ws.sendTextTts(action.content);
        } else if (caps.supportsTextMsg) {
          this.ws.sendTextMsg(action.content);
        } else if (caps.supportsTextDialog) {
          this.ws.sendTextDialog(action.content);
        } else if (caps.supportsTextTts) {
          this.ws.sendTextTts(action.content);
        }
        this.markAvatarSpeaking(action.content, now);
      }

      const prev = this.snapshot.interactionStats ?? {
        dispatchedCount: 0,
        blockedCount: 0,
        queueLength: 0,
      };
      this.emitSnapshot({
        interactionStats: {
          ...prev,
          dispatchedCount: prev.dispatchedCount + 1,
          queueLength: this.engine.getQueueLength(),
          lastDispatchedText: action.content,
          lastDispatchedAt: now,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitSnapshot({ lastError: `弹幕互动下发失败: ${msg}` });
    }
  }

  private startInteractionDispatchLoop(params: ChannelStartParams): void {
    this.stopDispatchLoop();
    if (params.productMode !== 'avatar') return;

    this.dispatchTimer = setInterval(() => {
      this.dispatchPendingInteraction(params);
    }, 1000);
  }

  private stopDispatchLoop(): void {
    if (this.dispatchTimer) {
      clearInterval(this.dispatchTimer);
      this.dispatchTimer = null;
    }
  }

  private scheduleAutoRenewal(): void {
    if (this.renewTimer) clearTimeout(this.renewTimer);
    this.renewTimer = setTimeout(() => {
      if (this.lastParams) {
        void this.stop().then(() => this.lastParams && this.start(this.lastParams));
      }
    }, OFFICIAL_PRICING.autoRenewThresholdSeconds * 1000);
  }

  // ==================== Avatar Live Commands ====================

  sendManualText(
    text: string,
    mode: 'auto' | 'msg' | 'tts' | 'dialog' = 'auto',
    opts?: { interrupt?: boolean }
  ): void {
    if (!this.ws || this.ws.getState() !== 'ready' || !this.lastParams) return;
    if (opts?.interrupt) {
      try {
        this.ws.interruptAudio();
      } catch {
        // ignore interrupt race
      }
      this.avatarSpeakingUntil = 0;
      this.lastAvatarTranscriptionAt = 0;
    }
    const now = Date.now();
    if (mode === 'msg') {
      this.ws.sendTextMsg(text);
      this.markAvatarSpeaking(text, now);
      return;
    }
    if (mode === 'tts') {
      this.ws.sendTextTts(text);
      this.markAvatarSpeaking(text, now);
      return;
    }
    if (mode === 'dialog') {
      this.ws.sendTextDialog(text);
      this.markAvatarSpeaking(text, now);
      return;
    }
    const caps = getProviderCapabilities(this.lastParams.region, this.lastParams.voiceProvider);
    if (caps.supportsTextMsg) this.ws.sendTextMsg(text);
    else if (caps.supportsTextDialog) this.ws.sendTextDialog(text);
    else if (caps.supportsTextTts) this.ws.sendTextTts(text);
    this.markAvatarSpeaking(text, now);
  }

  triggerAction(actionText: string): Promise<CommandResultEvent> | null {
    if (!this.ws || this.ws.getState() !== 'ready') return null;
    return this.ws.sendTextAction(actionText);
  }

  sendInterrupt(): void {
    this.ws?.interruptAudio();
    this.avatarSpeakingUntil = 0;
    this.lastAvatarTranscriptionAt = 0;
    this.emitSnapshot({ avatarSpeaking: false });
  }

  baselineReset(): Promise<CommandResultEvent> | null {
    if (!this.ws || this.ws.getState() !== 'ready') return null;
    return this.ws.baselineReset();
  }

  private async normalizePromptImageUri(uri: string): Promise<string> {
    const trimmed = uri.trim();
    const isRelativeLocal = trimmed.startsWith('./') || trimmed.startsWith('/');
    if (!isRelativeLocal && (!trimmed.startsWith('data:image/') || trimmed.length < 1_200_000)) {
      return trimmed;
    }
    // 本地静态预设图或大尺寸 base64 自动转为 <=1280px JPEG data URI，适配 Vidu S3 官方接口
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxEdge = 1280;
          const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(64, Math.round(img.width * scale));
          const h = Math.max(64, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(trimmed);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.86);
          resolve(isRelativeLocal || compressed.length < trimmed.length ? compressed : trimmed);
        } catch {
          resolve(trimmed);
        }
      };
      img.onerror = () => resolve(trimmed);
      img.src = trimmed;
    });
  }

  async promptOperation(images: PromptOperationImage[]): Promise<CommandResultEvent | null> {
    if (!this.ws || this.ws.getState() !== 'ready') return null;
    const valid = images.filter((i) => i.image_uri?.trim());
    if (valid.length === 0) {
      throw new Error('缺少参考图（image_uri），Vidu S3 数字人实时换装/换景必须提供参考图 URL 或本地图片');
    }
    this.emitSnapshot({ promptOpPending: true, lastError: null });
    try {
      const normalized: PromptOperationImage[] = [];
      for (const item of valid.slice(0, 3)) {
        normalized.push({
          ...item,
          image_uri: await this.normalizePromptImageUri(item.image_uri),
        });
      }
      const res = await this.ws.promptOperation(normalized);
      this.emitSnapshot({ promptOpPending: false });
      return res;
    } catch (err) {
      this.emitSnapshot({ promptOpPending: false });
      throw err;
    }
  }

  switchAvatar(avatarId: string, switchVideos: string[]): Promise<CommandResultEvent> | null {
    if (!this.ws || this.ws.getState() !== 'ready') return null;
    return this.ws.switchAvatar({
      avatar_id: avatarId,
      switch_videos: switchVideos,
      switch_on_ready: true,
    });
  }

  updateSessionConfig(patch: SessionUpdatePayload): Promise<CommandResultEvent> | null {
    if (!this.ws || this.ws.getState() !== 'ready') return null;
    return this.ws.updateSession(patch);
  }

  // ==================== Editing Live Commands ====================

  async updateEditingPrompt(
    prompt: string,
    images?: string[],
    enhance = true
  ): Promise<CommandResultEvent | null> {
    if (!this.ws || this.ws.getState() !== 'ready') return null;
    if (this.snapshot.editingPending) {
      throw new Error('上一条编辑效果仍在处理中，请等待回执完成后再提交');
    }
    this.emitSnapshot({ editingPending: true, lastError: null });
    try {
      const normalizedImages = await Promise.all(
        (images ?? []).filter(Boolean).map((img) => this.normalizePromptImageUri(img))
      );
      const res = await this.ws.updateEditing({
        prompt,
        images: normalizedImages,
        enhance,
      });
      this.emitSnapshot({ editingPending: false });
      return res;
    } catch (err) {
      this.emitSnapshot({ editingPending: false });
      throw err;
    }
  }

  async stop(): Promise<LiveSessionInfo | null> {
    this.stopDispatchLoop();
    this.stopStageFramePump();
    await this.stopDirectRtmp();
    if (this.renewTimer) {
      clearTimeout(this.renewTimer);
      this.renewTimer = null;
    }

    const liveId = this.snapshot.liveId;
    this.ws?.hangup();
    this.ws = null;

    if (this.rtcEngine) {
      try {
        await this.rtcEngine.leaveChannel?.();
        this.rtcEngine.destroy?.();
      } catch {
        // ignore
      }
      this.rtcEngine = null;
    }
    if (this.remoteVideoEl) {
      try {
        this.remoteVideoEl.pause();
        this.remoteVideoEl.srcObject = null;
        this.remoteVideoEl.remove();
      } catch {
        // ignore
      }
      this.remoteVideoEl = null;
    }
    this.boundRemoteUid = null;

    let finalInfo: LiveSessionInfo | null = null;
    if (liveId && this.http) {
      for (let i = 0; i < 4; i++) {
        try {
          const res = await this.http.getLiveSession(liveId);
          finalInfo = res.live;
          if (res.live.status === 'ended') break;
        } catch {
          break;
        }
        await new Promise((r) => setTimeout(r, 800));
      }
    }

    this.emitSnapshot({
      controlState: 'closed',
      mediaReady: false,
      rtcJoined: false,
      editingPending: false,
      officialBilling: finalInfo
        ? {
            billedSeconds: finalInfo.billed_seconds ?? 0,
            creditsCost: finalInfo.credits_cost ?? finalInfo.billed_seconds ?? 0,
          }
        : undefined,
    });
    return finalInfo;
  }
}

/**
 * 使用 Vidu S3 官方纯语音模式 (call_mode: 'audio') 进行真实云端音色试听。
 * 试听默认 9 秒后自动挂断止损，确保单次试听仅消耗数积分，听到 100% 官方云端真实原声。
 */
export async function auditionOfficialVoice(params: {
  region: ViduRegion;
  apiKey: string;
  voice: string;
  voiceProvider: VoiceModelProvider;
  sampleLine: string;
  durationMs?: number;
  onEnded?: () => void;
}): Promise<{ stop: () => Promise<void> }> {
  const http = createChannelHttpClient({
    region: params.region,
    apiKey: params.apiKey,
  });

  const resp = await http.createAvatarSession({
    model: 'vidu-s3',
    call_mode: 'audio',
    rtc: { provider: 'artc' },
    voice_model: { provider: params.voiceProvider },
    avatar: {
      persona: `你正在进行音色试听，请立刻用自然亲切的语气朗读以下句子，不要添加多余解释：${params.sampleLine}`,
      voice: params.voice,
    },
  });

  let ws: ViduControlSocket | null = null;
  let engine: AliRtcEngineLike | null = null;
  let stopped = false;
  let autoTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = async () => {
    if (stopped) return;
    stopped = true;
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
    try {
      ws?.hangup();
    } catch {
      // ignore
    }
    ws = null;
    if (engine) {
      try {
        await engine.leaveChannel?.();
        engine.destroy?.();
      } catch {
        // ignore
      }
      engine = null;
    }
    params.onEnded?.();
  };

  try {
    await loadAliRtcSdk();
    const win = window as unknown as Record<string, unknown>;
    const AliRtcEngine = win.AliRtcEngine as { getInstance?: () => AliRtcEngineLike } | undefined;
    const DingRTC = win.DingRTC as { createClient?: () => AliRtcEngineLike } | undefined;
    engine = AliRtcEngine?.getInstance?.() ?? DingRTC?.createClient?.() ?? null;
    if (!engine?.joinChannel) {
      throw new Error('AliRTC SDK 未就绪，无法播放云端音色');
    }

    ws = new ViduControlSocket({
      region: params.region,
      liveId: resp.live.id,
      clientSecret: resp.client_secret,
    });
    ws.connect();

    // 等待 WS 就绪
    const t0 = Date.now();
    while (Date.now() - t0 < 20_000) {
      const st = ws.getState();
      if (st === 'ready') break;
      if (st === 'closed') throw new Error('音色试听 WS 连接关闭');
      await new Promise((r) => setTimeout(r, 150));
    }
    if (ws.getState() !== 'ready') throw new Error('等待 Vidu S3 音色试听连接超时');

    const rtc = resp.rtc;
    if (!rtc) throw new Error('未返回 RTC 音频房间凭证');
    let appId = String(rtc.app_id ?? '');
    let channelId = String(rtc.channel_id ?? rtc.room_id ?? '');
    let userId = String(rtc.user_id ?? '');
    let token = String(rtc.token ?? '');
    let nonce = typeof rtc.nonce === 'string' ? rtc.nonce : '';
    const rawTs = rtc.timestamp ?? rtc.token_expire_at;
    let timestamp =
      rawTs !== undefined && rawTs !== null && Number.isFinite(Number(rawTs))
        ? Number(rawTs)
        : Math.floor(Date.now() / 1000) + 3600;

    if (token && !/^[0-9a-f]{32,}$/i.test(token)) {
      try {
        const decoded = JSON.parse(window.atob(token)) as Record<string, unknown>;
        if (typeof decoded.token === 'string' && decoded.token) {
          token = decoded.token;
          appId = String(decoded.appid ?? decoded.appId ?? appId);
          channelId = String(decoded.channelid ?? decoded.channelId ?? channelId);
          userId = String(decoded.userid ?? decoded.userId ?? userId);
          if (typeof decoded.nonce === 'string') nonce = decoded.nonce;
          if (decoded.timestamp !== undefined && Number.isFinite(Number(decoded.timestamp))) {
            timestamp = Number(decoded.timestamp);
          }
        }
      } catch {
        // ignore
      }
    }

    engine.setAutoSubscribe?.(true, true);
    engine.setDefaultSubscribeAllRemoteAudioStreams?.(true);
    engine.subscribeAllRemoteAudioStreams?.(true);
    await engine.joinChannel({ appId, channelId, userId, token, timestamp, nonce }, userId);

    // 发送示范台词让云端音色立即开口
    if (params.voiceProvider === 'doubao') {
      ws.sendTextTts(params.sampleLine);
    } else {
      ws.sendTextMsg(`请用你的声音直接说出这句话：${params.sampleLine}`);
    }

    autoTimer = setTimeout(() => {
      void cleanup();
    }, params.durationMs ?? 9000);

    return { stop: cleanup };
  } catch (err) {
    await cleanup();
    throw err;
  }
}