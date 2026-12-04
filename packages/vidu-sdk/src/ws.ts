import { VIDU_HOSTS } from './capabilities.js';
import type {
  CommandResultEvent,
  EditingUpdatePayload,
  PromptOperationImage,
  SessionUpdatePayload,
  SignalEnvelope,
  SwitchAvatarPayload,
  ViduRegion,
} from './types.js';

export type ControlSocketState =
  | 'idle'
  | 'connecting'
  | 'initializing'
  | 'ready'
  | 'reconnecting'
  | 'closed';

export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener?(type: string, listener: (event: unknown) => void): void;
}

export interface ViduControlSocketOptions {
  region: ViduRegion;
  liveId: string;
  clientSecret: string;
  wsFactory?: (url: string) => WebSocketLike;
  initTimeoutMs?: number;
  notReadyRetryMs?: number;
  onStateChange?: (state: ControlSocketState) => void;
  onForceHangup?: (reason: string) => void;
  onCommandResult?: (result: CommandResultEvent) => void;
  onTranscription?: (event: { role: 'user' | 'avatar'; text: string; raw: SignalEnvelope }) => void;
  onError?: (err: { source?: string; code?: string; message: string }) => void;
}

interface PendingCommand {
  source: string;
  resolve: (result: CommandResultEvent) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Implements the Vidu S3 WebSocket Control Protocol (Avatar & Editing).
 * - Uses numeric monotonic conn_id versioning for safe reconnects
 * - Retries conn_init on NOT_READY up to 60s
 * - Stops auto-reconnect on CONN_REPLACED (4001) or CONN_VERSION_STALE (4409)
 * - Correlates type=104 results by (conn_id, seq_id, source), properly ignoring switch_avatar progress frames
 */
export class ViduControlSocket {
  private readonly opts: ViduControlSocketOptions;
  private ws: WebSocketLike | null = null;
  private state: ControlSocketState = 'idle';
  private connVersion = 0;
  private seqId = 0;
  private initStartedAt = 0;
  private initRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private pendingCommands = new Map<string, PendingCommand>();
  private intentionallyClosed = false;

  constructor(opts: ViduControlSocketOptions) {
    this.opts = opts;
  }

  getState(): ControlSocketState {
    return this.state;
  }

  getConnId(): string {
    return String(this.connVersion);
  }

  private setState(next: ControlSocketState): void {
    if (this.state !== next) {
      this.state = next;
      this.opts.onStateChange?.(next);
    }
  }

  buildConnectUrl(): string {
    const query = new URLSearchParams({
      live_id: this.opts.liveId,
      conn_id: String(this.connVersion),
      client_secret: this.opts.clientSecret,
    });
    return `${VIDU_HOSTS[this.opts.region].ws}/live/ws/live/connect?${query.toString()}`;
  }

  connect(): void {
    this.intentionallyClosed = false;
    this.connVersion += 1;
    this.seqId = 0;
    this.initStartedAt = Date.now();
    this.setState(this.connVersion > 1 ? 'reconnecting' : 'connecting');

    const url = this.buildConnectUrl();
    const factory = this.opts.wsFactory ?? ((u: string) => new WebSocket(u) as unknown as WebSocketLike);
    const socket = factory(url);
    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      this.setState('initializing');
      this.sendConnInit();
    });

    socket.addEventListener('message', (ev: unknown) => {
      if (this.ws !== socket) return;
      const data = typeof ev === 'object' && ev !== null && 'data' in ev ? String((ev as { data: unknown }).data) : '';
      this.handleMessage(data);
    });

    socket.addEventListener('error', () => {
      if (this.ws !== socket) return;
      this.opts.onError?.({ source: 'ws', code: 'WS_ERROR', message: 'WebSocket transport error' });
    });

    socket.addEventListener('close', (ev: unknown) => {
      if (this.ws !== socket) return;
      this.clearTimers();
      this.rejectAllPending(new Error('WebSocket closed before command completed'));
      const code = typeof ev === 'object' && ev !== null && 'code' in ev ? Number((ev as { code: unknown }).code) : 1000;

      if (code === 4001 || code === 4409) {
        // CONN_REPLACED (4001) or CONN_VERSION_STALE (4409): never auto-hijack
        this.intentionallyClosed = true;
        this.opts.onError?.({
          source: 'conn',
          code: code === 4001 ? 'CONN_REPLACED' : 'CONN_VERSION_STALE',
          message: code === 4001 ? 'Connection was replaced by a newer client' : 'Connection version stale',
        });
      }

      if (!this.intentionallyClosed && code !== 1000 && this.reconnectAttempts < 5) {
        this.reconnectAttempts += 1;
        const delayMs = Math.min(10_000, 1500 * this.reconnectAttempts);
        this.setState('reconnecting');
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          if (!this.intentionallyClosed) {
            this.connect();
          }
        }, delayMs);
        return;
      }

      this.setState('closed');
    });
  }

  disconnect(): void {
    this.intentionallyClosed = true;
    this.clearTimers();
    this.rejectAllPending(new Error('Client disconnected'));
    if (this.ws) {
      try {
        this.ws.close(1000, 'client_disconnect');
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.setState('closed');
  }

  private clearTimers(): void {
    if (this.initRetryTimer) {
      clearTimeout(this.initRetryTimer);
      this.initRetryTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private rejectAllPending(err: Error): void {
    for (const entry of this.pendingCommands.values()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pendingCommands.clear();
  }

  private nextSeq(): number {
    this.seqId += 1;
    return this.seqId;
  }

  private sendRaw(envelope: SignalEnvelope): void {
    if (!this.ws || this.ws.readyState !== 1) {
      throw new Error(`Cannot send signal type=${envelope.type}: WebSocket is not open`);
    }
    this.ws.send(JSON.stringify(envelope));
  }

  private assertReady(commandName: string): void {
    if (this.state !== 'ready') {
      throw new Error(`Cannot send ${commandName}: control socket is in state "${this.state}", expected "ready"`);
    }
  }

  private sendConnInit(): void {
    const seq = this.nextSeq();
    this.sendRaw({
      type: 1,
      live_id: this.opts.liveId,
      conn_id: this.getConnId(),
      seq_id: seq,
      payload: {
        conn_init: { version: 1 },
      },
    });
  }

  private handleMessage(rawText: string): void {
    let msg: SignalEnvelope;
    try {
      msg = JSON.parse(rawText) as SignalEnvelope;
    } catch {
      return;
    }

    if (msg.live_id && msg.live_id !== this.opts.liveId) {
      return;
    }

    switch (msg.type) {
      case 2: {
        // conn_init_ack
        const ack = (msg.payload as { conn_init_ack?: { success?: boolean; error_code?: string; error_msg?: string } })?.conn_init_ack;
        if (ack?.success === true) {
          this.clearTimers();
          this.reconnectAttempts = 0;
          this.setState('ready');
        } else if (ack?.error_code === 'NOT_READY') {
          const timeoutMs = this.opts.initTimeoutMs ?? 60_000;
          const retryMs = this.opts.notReadyRetryMs ?? 2_500;
          if (Date.now() - this.initStartedAt + retryMs < timeoutMs && !this.intentionallyClosed) {
            this.clearTimers();
            this.initRetryTimer = setTimeout(() => {
              if (this.state === 'initializing' && this.ws?.readyState === 1) {
                this.sendConnInit();
              }
            }, retryMs);
          } else {
            this.opts.onError?.({
              source: 'conn_init',
              code: 'INIT_TIMEOUT',
              message: ack.error_msg || 'Control channel initialization timed out (NOT_READY)',
            });
            this.disconnect();
          }
        } else {
          this.opts.onError?.({
            source: 'conn_init',
            code: ack?.error_code || 'INIT_FAILED',
            message: ack?.error_msg || 'Control channel initialization failed',
          });
        }
        break;
      }

      case 6: {
        // force_hangup
        const reason =
          (msg.payload as { hangup?: { hangup_reason?: string } })?.hangup?.hangup_reason || 'unknown';
        this.opts.onForceHangup?.(reason);
        this.disconnect();
        break;
      }

      case 9:
      case 10: {
        // transcription: type=9 user, type=10 avatar
        const payload = (msg.payload ?? {}) as Record<string, unknown>;
        const text =
          String(
            (payload.transcription as { text?: string } | undefined)?.text ??
              payload.text ??
              payload.content ??
              ''
          );
        if (text) {
          this.opts.onTranscription?.({
            role: msg.type === 9 ? 'user' : 'avatar',
            text,
            raw: msg,
          });
        }
        break;
      }

      case 103: {
        // server error frame
        const err = (msg.payload as { error?: { source?: string; code?: string; message?: string } })?.error;
        const source = err?.source || 'unknown';
        const code = err?.code || 'SERVER_ERROR';
        const message = err?.message || 'Server returned an error frame';
        this.opts.onError?.({ source, code, message });

        if (msg.seq_id !== undefined) {
          const key = `${this.getConnId()}:${msg.seq_id}:${source}`;
          const pending = this.pendingCommands.get(key);
          if (pending) {
            clearTimeout(pending.timer);
            this.pendingCommands.delete(key);
            pending.reject(new Error(`${code}: ${message}`));
          }
        }
        break;
      }

      case 104: {
        // final (or progress) command result frame
        const inner = (msg.payload as { msg?: Record<string, unknown> })?.msg;
        if (!inner) return;
        const source = String(inner.source ?? '');
        const status = inner.status as CommandResultEvent['status'] | undefined;
        const event: CommandResultEvent = {
          live_id: msg.live_id,
          conn_id: msg.conn_id,
          seq_id: msg.seq_id,
          source,
          status,
          success: typeof inner.success === 'boolean' ? inner.success : undefined,
          code: typeof inner.code === 'string' ? inner.code : undefined,
          message: typeof inner.message === 'string' ? inner.message : undefined,
          msg_id: typeof inner.msg_id === 'string' ? inner.msg_id : undefined,
        };

        this.opts.onCommandResult?.(event);

        // switch_avatar emits preparing -> running -> finished; only resolve on finished or non-progress frames
        if (source === 'switch_avatar' && status && status !== 'finished') {
          return;
        }

        if (msg.seq_id !== undefined) {
          const key = `${msg.conn_id ?? this.getConnId()}:${msg.seq_id}:${source}`;
          const pending = this.pendingCommands.get(key);
          if (pending) {
            clearTimeout(pending.timer);
            this.pendingCommands.delete(key);
            if (event.success === true) {
              pending.resolve(event);
            } else {
              pending.reject(new Error(`${event.code || 'COMMAND_FAILED'}: ${event.message || 'Command failed'}`));
            }
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private sendTrackedCommand(
    type: number,
    source: string,
    payload: Record<string, unknown>,
    timeoutMs = 30_000
  ): Promise<CommandResultEvent> {
    this.assertReady(source);
    const seq = this.nextSeq();
    const connId = this.getConnId();
    const key = `${connId}:${seq}:${source}`;

    return new Promise<CommandResultEvent>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingCommands.delete(key);
        reject(new Error(`Timed out waiting for type=104 result of ${source} (seq=${seq})`));
      }, timeoutMs);

      this.pendingCommands.set(key, { source, resolve, reject, timer });
      try {
        this.sendRaw({
          type,
          live_id: this.opts.liveId,
          conn_id: connId,
          seq_id: seq,
          payload,
        });
      } catch (err) {
        clearTimeout(timer);
        this.pendingCommands.delete(key);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  // ==================== Runtime Control Commands ====================

  sendTextMsg(content: string, msgId = `msg-${Date.now()}`): number {
    this.assertReady('text_msg');
    const seq = this.nextSeq();
    this.sendRaw({
      type: 99,
      live_id: this.opts.liveId,
      conn_id: this.getConnId(),
      seq_id: seq,
      payload: { text_msg: { msg_id: msgId, content, timestamp: Date.now() } },
    });
    return seq;
  }

  sendTextTts(content: string, msgId = `tts-${Date.now()}`): number {
    this.assertReady('text_tts');
    const seq = this.nextSeq();
    this.sendRaw({
      type: 100,
      live_id: this.opts.liveId,
      conn_id: this.getConnId(),
      seq_id: seq,
      payload: { text_tts: { msg_id: msgId, content } },
    });
    return seq;
  }

  sendTextAction(content: string, msgId = `act-${Date.now()}`): Promise<CommandResultEvent> {
    return this.sendTrackedCommand(101, 'text_action', {
      text_action: { msg_id: msgId, content },
    });
  }

  sendTextDialog(content: string, msgId = `dlg-${Date.now()}`): number {
    this.assertReady('text_dialog');
    const seq = this.nextSeq();
    this.sendRaw({
      type: 102,
      live_id: this.opts.liveId,
      conn_id: this.getConnId(),
      seq_id: seq,
      payload: { text_dialog: { msg_id: msgId, content } },
    });
    return seq;
  }

  interruptAudio(): number {
    this.assertReady('audio_interrupted');
    const seq = this.nextSeq();
    this.sendRaw({
      type: 7,
      live_id: this.opts.liveId,
      conn_id: this.getConnId(),
      seq_id: seq,
      payload: {},
    });
    return seq;
  }

  updateSession(update: SessionUpdatePayload): Promise<CommandResultEvent> {
    return this.sendTrackedCommand(97, 'session_update', {
      session_update: update,
    });
  }

  promptOperation(images: PromptOperationImage[]): Promise<CommandResultEvent> {
    return this.sendTrackedCommand(11, 'prompt_operation', {
      prompt_operation: {
        op_type: 'switch',
        images,
      },
    });
  }

  baselineReset(): Promise<CommandResultEvent> {
    return this.sendTrackedCommand(15, 'baseline_reset', {});
  }

  switchAvatar(payload: SwitchAvatarPayload): Promise<CommandResultEvent> {
    return this.sendTrackedCommand(16, 'switch_avatar', {
      switch_avatar: payload,
    }, 120_000);
  }

  updateEditing(payload: EditingUpdatePayload): Promise<CommandResultEvent> {
    return this.sendTrackedCommand(19, 'editing', {
      editing: {
        enhance: true,
        images: [],
        ...payload,
      },
    });
  }

  hangup(): void {
    if (this.state === 'ready' && this.ws?.readyState === 1) {
      const seq = this.nextSeq();
      this.sendRaw({
        type: 5,
        live_id: this.opts.liveId,
        conn_id: this.getConnId(),
        seq_id: seq,
        payload: {},
      });
    }
    this.disconnect();
  }
}