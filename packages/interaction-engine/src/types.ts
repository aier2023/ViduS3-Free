export type PlatformId =
  | 'douyin'
  | 'wechat_channels'
  | 'kuaishou'
  | 'xiaohongshu'
  | 'bilibili'
  | 'taobao'
  | 'tiktok'
  | 'youtube'
  | 'twitch'
  | 'custom';

export type InteractionEventKind =
  | 'comment'
  | 'gift'
  | 'superchat'
  | 'like'
  | 'enter'
  | 'follow'
  | 'share';

export interface NormalizedEvent {
  id: string;
  channelId: string;
  platform: PlatformId;
  kind: InteractionEventKind;
  user: string;
  body: string;
  gift?: string;
  count?: number;
  amount?: number;
  timestamp: number;
}

export interface GiftRule {
  gift: string;
  command: string;
  /** Optional non-interrupting Vidu S3 text_action (type=101) */
  actionOnly?: string;
  cooldownMs: number;
}

export interface PresetBlockWordCategory {
  id: string;
  label: string;
  words: string[];
}

export interface InteractionEngineConfig {
  channelId: string;
  /** true = filter out (do not respond to) this event kind */
  filters: Record<InteractionEventKind, boolean>;
  /** Preset negative / prohibited words */
  blockWords: string[];
  /** Whether preset blockWords are active (defaults to true) */
  presetBlockWordsEnabled?: boolean;
  /** User-defined custom prohibited words */
  customBlockWords?: string[];
  /** Blacklisted viewer usernames (case-insensitive trimmed match) */
  blockedUsers?: string[];
  /** Master toggle for automatic danmaku replies (defaults to true) */
  autoInteractEnabled?: boolean;
  /** Ported from vidus extension: limit long-text/poem/novel requests to 2-3 brief sentences */
  briefReply?: boolean;
  /** Ported from vidus extension: gifts trigger action immediately & batch thanks speech later */
  giftOnlyAction?: boolean;
  /** Ported from vidus extension: merge consecutive comments from same user or same text */
  mergeSameUserComments?: boolean;
  /** Ported from vidus extension: periodic broadcast switch */
  broadcastEnabled?: boolean;
  /** Periodic broadcast interval in minutes */
  broadcastIntervalMinutes?: number;
  /** Periodic broadcast scripts */
  broadcastMessages?: string[];
  /** Minimum interval (ms) between consecutive speech dispatches */
  minGapMs?: number;
  giftRules: GiftRule[];
  userCooldownMs: number;
  dedupeWindowMs: number;
  maxEventAgeMs: number;
  maxQueueSize: number;
  idleEnabled: boolean;
  idleSeconds: number;
  idleTopics: string[];
  /** Whether current voice_model supports text_msg; if false (e.g. cn doubao), fallback to text_tts */
  preferTtsOnly: boolean;
}

export interface DispatchAction {
  kind: 'text_msg' | 'text_tts' | 'text_action' | 'text_dialog';
  content: string;
  priority: number;
  interrupt?: boolean;
  sourceEvent?: NormalizedEvent;
}

export interface PlatformDomRule {
  platform: PlatformId;
  name: string;
  region: 'cn' | 'global';
  defaultUrl: string;
  transport: 'dom' | 'api';
  selectors?: {
    roots: string[];
    rows: string;
    user: string;
    body: string;
    gift?: string;
    count?: string;
  };
  version: string;
}