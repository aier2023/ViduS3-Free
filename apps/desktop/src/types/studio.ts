import type {
  AvatarResolution,
  ModerationLevel,
  ViduRegion,
  VoiceModelProvider,
} from '@vidus3/vidu-sdk';
import type { NormalizedEvent, PlatformId } from '@vidus3/interaction-engine';

export interface DanmakuFeedItem extends NormalizedEvent {
  moderationResult?: {
    accepted: boolean;
    reason?: string;
  };
}

export type WorkspaceId = 'avatar' | 'assets' | 'output' | 'history' | 'about';

export interface AboutPageConfig {
  appName: string;
  version: string;
  author: string;
  authorTitle: string;
  tagline: string;
  description: string;
  highlights: string[];
  license: string;
  githubUrl: string;
  copyright: string;
}

export const DEFAULT_ABOUT_CONFIG: AboutPageConfig = {
  appName: 'Vidu S3 Studio Free',
  version: 'v1.0.0-oss',
  author: 'aier2023',
  authorTitle: 'Open Source Contributor',
  tagline: '开源免费的 Vidu S3 实时数字人直播导播桌面端（无后台 · 自填 Vidu API Key 直连官方）',
  description:
    'Vidu S3 Studio Free 是一款完全本地运行、零商业后台依赖的开源桌面端应用。只需在前端填入您自己的 Vidu S3 API Key，即可直连 Vidu 官方国内/海外节点驱动实时互动数字人，并配合多平台弹幕静默采集、内置虚拟摄像头、OBS WebSocket 联动与 FFmpeg RTMP 推流快速搭建 AI 数字人直播间。',
  highlights: [
    '纯本地运行、零后台服务，自带 Vidu API Key 本地加密存储并直连 Vidu 官方接口',
    '支持 720p / 1080p / 2K 画质自选，不限制本地自定义角色方案数量',
    '支持抖音 / 视频号 / B站 / 快手 / TikTok / YouTube / Twitch 弹幕礼物静默采集',
    '内置违禁词过滤、黑名单、刷屏合并、冷场暖场与定时循环播报引擎',
    '内置虚拟摄像头（免装 OBS 接入直播伴侣）、OBS WebSocket 一键绑定与 FFmpeg RTMP 直推',
    '支持用自有 Key 直接查询 Vidu 官方历史会话账单与录播回放',
  ],
  license: 'MIT License',
  githubUrl: 'https://github.com/aier2023',
  copyright: '© 2026 Vidu S3 Studio Free · MIT Open Source',
};

export interface LiveLinkageRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: 'gift' | 'comment' | 'any';
  keywords: string;
  avatarScript: string;
  editingEnabled: boolean;
  editingPrompt: string;
  editingRefImage: string;
  durationSeconds: number;
}

export interface AudioRoutingConfig {
  broadcastAudioMode: 'avatar-only' | 'avatar-and-desktop';
  micControlEnabled: boolean;
  micToAudience: boolean;
  micMode: 'command' | 'repeat';
  micDeviceId: string;
  avatarVolume: number;
  desktopVolume: number;
}

export interface CharacterProfile {
  id: string;
  name: string;
  builtIn?: boolean;
  tagline: string;
  avatarId: string;
  avatarImageUri: string;
  voice: string;
  voiceProvider: VoiceModelProvider;
  persona: string;
  greeting: string;
  actionLibraryId: string;
  knowledgeBaseId: string;
  knowledgeFaq: string[];
  updatedAt: string;
}

export interface DanmakuModerationConfig {
  autoInteractEnabled: boolean;
  presetBlockWordsEnabled: boolean;
  customBlockWords: string[];
  blockedUsers: string[];
  briefReply?: boolean;
  giftOnlyAction?: boolean;
  mergeSameUserComments?: boolean;
  broadcastEnabled?: boolean;
  broadcastIntervalMinutes?: number;
  broadcastMessages?: string[];
  minGapMs?: number;
  filters?: {
    comment: boolean;
    gift: boolean;
    superchat: boolean;
    like: boolean;
    enter: boolean;
    follow: boolean;
    share: boolean;
  };
  idleEnabled?: boolean;
  idleSeconds?: number;
  idleTopics?: string[];
}

export const DEFAULT_DANMAKU_MODERATION: DanmakuModerationConfig = {
  autoInteractEnabled: true,
  presetBlockWordsEnabled: true,
  customBlockWords: [],
  blockedUsers: [],
  briefReply: true,
  giftOnlyAction: true,
  mergeSameUserComments: true,
  broadcastEnabled: false,
  broadcastIntervalMinutes: 5,
  broadcastMessages: [
    '欢迎新进直播间的家人们，点个免费关注不迷路，有问题直接打在公屏上哦！',
    '喜欢主播的朋友可以点点小红心，有问题直接打在评论区实时互动哦！',
  ],
  minGapMs: 2500,
  filters: {
    comment: false,
    gift: false,
    superchat: false,
    like: true,
    enter: false,
    follow: false,
    share: false,
  },
  idleEnabled: true,
  idleSeconds: 25,
  idleTopics: [
    '欢迎刚进直播间的朋友，点个关注，想看什么内容直接打在公屏上！',
    '大家也可以在评论区提问，我会实时互动解答哦。',
  ],
};

export interface LiveChannel {
  id: string;
  name: string;
  region: ViduRegion;
  voiceProvider: VoiceModelProvider;
  resolution: AvatarResolution;
  moderation: ModerationLevel;
  aspect: 'portrait' | 'landscape';
  platform: PlatformId;
  roomInput: string;
  embeddedPreviewOpen: boolean;
  collectorOpen: boolean;
  collectorCount: number;
  apiKey: string;
  avatarId: string;
  avatarImageUri: string;
  voice: string;
  persona: string;
  activeProfileId?: string;
  activeProfileName?: string;
  localKnowledgeText?: string;
  enableIdleMotion: boolean;
  actionLibraryId: string;
  knowledgeBaseId: string;
  memoryUserId: string;
  enableRecording: boolean;
  autoLinkageEnabled?: boolean;
  linkageRules: LiveLinkageRule[];
  audioRouting: AudioRoutingConfig;
  danmakuModeration?: DanmakuModerationConfig;
  rtmpUrl: string;
  rtmpKey: string;
  status: 'idle' | 'starting' | 'live';
  elapsedSeconds: number;
}

export interface ObsSavedConfig {
  url: string;
  password: string;
  ffmpegPath: string;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warn' | 'error';
  text: string;
}

export const DEFAULT_LINKAGE_RULES: LiveLinkageRule[] = [
  {
    id: 'link-gift-thanks',
    name: '刷大礼物 → 欢呼致谢 + 换装/特效互动',
    enabled: true,
    triggerType: 'gift',
    keywords: '跑车,嘉年华,火箭,礼花,玫瑰',
    avatarScript: '太感谢老板送的大礼物！大家把排面打在公屏上！',
    editingEnabled: true,
    editingPrompt: '保持人物口型、表情和肢体动作完全一致，切换为精致礼服穿搭与柔光棚拍氛围',
    editingRefImage: '',
    durationSeconds: 45,
  },
  {
    id: 'link-outfit-tryon',
    name: '公屏点「试穿/换装」→ 服装换装展示',
    enabled: true,
    triggerType: 'comment',
    keywords: '试穿1号,换装,1号链接',
    avatarScript: '好的宝宝！马上为您展示这款穿搭，喜欢的可以直接留言咨询尺码哦！',
    editingEnabled: true,
    editingPrompt: '保持人物面部身份、发型和动作不变，将身上服装实时替换为参考图服装，自然布料褶皱与棚拍光影',
    editingRefImage: '',
    durationSeconds: 60,
  },
  {
    id: 'link-bg-scene',
    name: '公屏点「换展厅/换背景」→ 切换直播间背景',
    enabled: true,
    triggerType: 'comment',
    keywords: '换展厅,换背景,高端场景',
    avatarScript: '收到！立刻切换到新场景背景，大家看看整体氛围感怎么样？',
    editingEnabled: true,
    editingPrompt: '保留人物完整外观与动作，将直播间背景实时替换为参考图实景展厅，暖色氛围灯与柔和景深',
    editingRefImage: '',
    durationSeconds: 60,
  },
];

export const DEFAULT_AUDIO_ROUTING: AudioRoutingConfig = {
  broadcastAudioMode: 'avatar-only',
  micControlEnabled: true,
  micToAudience: false,
  micMode: 'command',
  micDeviceId: 'default',
  avatarVolume: 100,
  desktopVolume: 65,
};

export const BUILTIN_CHARACTER_PROFILE: CharacterProfile = {
  id: 'preset-official-xiaowei',
  name: '官方默认 · 小薇（咖啡馆小香风主播）',
  builtIn: true,
  tagline: '温柔知性 · 棕色微卷短发 + 米白黑边粗花呢小香风开衫 · 适合穿搭/生活美学/带货调试',
  avatarId: '',
  avatarImageUri: '',
  voice: 'Tina',
  voiceProvider: 'qwen_omni',
  persona:
    '你是标准默认数字人主播小薇，留着温柔的棕色微卷短发，身穿米白色黑边小香风开衫，正在阳光通透的都市咖啡馆与大家聊天分享穿搭与好物。性格温柔大方、自然亲切，说话像闺蜜聊天一样真实不僵硬。回复评论区弹幕控制在 25~50 字以内，先亲切称呼观众再解答尺码/面料/搭配或生活话题，收到礼物时微笑致谢。',
  greeting:
    '哈喽新进直播间的宝子们！今天这件米白小香风开衫是不是超显气质呀？想看试穿其他款式或者聊穿搭，直接把想法打在公屏上哦！',
  actionLibraryId: '',
  knowledgeBaseId: '',
  knowledgeFaq: [
    'Q: 主播今天穿的小香风外套什么面料？显瘦吗？\nA: 采用细腻粗花呢混纺面料，立体挺括不显臃肿，黑白撞色包边非常显气质！',
    'Q: 什么时候发货？支持退换吗？\nA: 现货 48 小时内发出，全程赠送运费险，支持 7 天无理由退换货。',
  ],
  updatedAt: '2026-01-01',
};

export const DEFAULT_CHANNELS: LiveChannel[] = [
  {
    id: 'ch-1',
    name: '默认直播间',
    region: 'cn',
    voiceProvider: 'qwen_omni',
    resolution: '720p',
    moderation: 'strict',
    aspect: 'portrait',
    platform: 'douyin',
    roomInput: '',
    embeddedPreviewOpen: false,
    collectorOpen: false,
    collectorCount: 0,
    apiKey: '',
    avatarId: '',
    avatarImageUri: '',
    voice: 'Tina',
    persona: BUILTIN_CHARACTER_PROFILE.persona,
    activeProfileId: BUILTIN_CHARACTER_PROFILE.id,
    activeProfileName: BUILTIN_CHARACTER_PROFILE.name,
    localKnowledgeText: BUILTIN_CHARACTER_PROFILE.knowledgeFaq.join('\n\n'),
    enableIdleMotion: true,
    actionLibraryId: '',
    knowledgeBaseId: '',
    memoryUserId: '',
    enableRecording: false,
    linkageRules: DEFAULT_LINKAGE_RULES.map((r) => ({ ...r })),
    audioRouting: { ...DEFAULT_AUDIO_ROUTING },
    danmakuModeration: { ...DEFAULT_DANMAKU_MODERATION, customBlockWords: [], blockedUsers: [] },
    rtmpUrl: '',
    rtmpKey: '',
    status: 'idle',
    elapsedSeconds: 0,
  },
];

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}