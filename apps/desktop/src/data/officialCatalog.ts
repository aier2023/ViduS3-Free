import type { VoiceModelProvider } from '@vidus3/vidu-sdk';
import type { CharacterProfile } from '../types/studio';

export interface OfficialVoiceItem {
  id: string;
  name: string;
  provider: VoiceModelProvider;
  gender: 'female' | 'male';
  accent: string;
  style: string;
  sampleLine: string;
  pitch?: number;
  rate?: number;
}

/**
 * Vidu S3 官方文档公共音色目录（Avatar 实时版）
 * 来源：docs/Vidu-S3接入文档-Avatar与Editing.md (#avatar--voice-catalog)
 */
export const OFFICIAL_VOICES: OfficialVoiceItem[] = [
  // qwen_omni 常用中文/多语种音色
  {
    id: 'Tina',
    name: '甜甜',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '普通话 / 多语种',
    style: '奶茶小姐姐，甜甜的、暖暖的（官方默认）',
    sampleLine: '哈喽宝子们，欢迎来到直播间！今天这件新款真的超显气质，想看试穿直接扣在公屏上哦！',
    pitch: 1.12,
    rate: 1.04,
  },
  {
    id: 'Serena',
    name: '苏瑶',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '普通话 / 多语种',
    style: '温柔小姐姐，知性大方',
    sampleLine: '欢迎新进来的朋友，这款面料非常柔软亲肤，日常通勤和约会穿都很合适。',
    pitch: 1.04,
    rate: 0.98,
  },
  {
    id: 'Qiao',
    name: '小乔妹',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '台湾口音 / 多语种',
    style: '表面甜妹、个性十足',
    sampleLine: '哎呀你终于来啦！我一直在等你呢，快看看今天这套搭配是不是超级好看！',
    pitch: 1.15,
    rate: 1.06,
  },
  {
    id: 'Cindy',
    name: '林欣宜',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '台湾口音 / 多语种',
    style: '甜美嗲嗲的台湾小姐姐',
    sampleLine: '哈喽大家好呀，今天有准备超多福利给大家，记得点点关注不要走开哦！',
    pitch: 1.18,
    rate: 1.0,
  },
  {
    id: 'Liora Mira',
    name: '清欢',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '普通话 / 多语种',
    style: '烟火人间的温柔声线',
    sampleLine: '慢慢挑不着急，有尺码或搭配问题随时问我，我一条一条仔细给你解答。',
    pitch: 1.0,
    rate: 0.95,
  },
  {
    id: 'Katerina',
    name: '卡捷琳娜',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '普通话 / 多语种',
    style: '御姐音色，韵律回味十足',
    sampleLine: '这件高定剪裁非常利落，上身气场直接拉满，懂品质的姐妹闭眼入就行。',
    pitch: 0.92,
    rate: 0.96,
  },
  {
    id: 'Mia',
    name: '舒然',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '普通话 / 多语种',
    style: '慢生活美学与日常治愈女声',
    sampleLine: '傍晚好呀，泡一杯热茶，我们一起聊聊今天的穿搭灵感吧。',
    pitch: 1.02,
    rate: 0.92,
  },
  {
    id: 'Momo',
    name: '茉兔',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '普通话 / 多语种',
    style: '撒娇搞怪，活泼逗趣',
    sampleLine: '哇感谢老板送的大礼物！这也太宠了吧，必须给你比个大大的心！',
    pitch: 1.2,
    rate: 1.1,
  },
  {
    id: 'Kiki',
    name: '阿清',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '粤语 / 多语种',
    style: '甜美港妹闺蜜',
    sampleLine: '大家好呀，欢迎来到直播间，呢款衫真系好靓又显瘦架！',
    pitch: 1.08,
    rate: 1.02,
  },
  {
    id: 'Sunny',
    name: '晴儿',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '四川话 / 多语种',
    style: '甜到心里的川妹子',
    sampleLine: '哈喽各位宝子，今天这波活动安逸得很，喜欢的赶紧上车哈！',
    pitch: 1.1,
    rate: 1.05,
  },
  {
    id: 'Jennifer',
    name: '詹妮弗',
    provider: 'qwen_omni',
    gender: 'female',
    accent: '美式英语 / 多语种',
    style: '品牌级电影质感美语女声（适合 TikTok 出海）',
    sampleLine: 'Hey everyone, welcome to the live show! Check out this stunning new collection right now.',
    pitch: 1.0,
    rate: 1.0,
  },
  {
    id: 'Ethan',
    name: '晨煦',
    provider: 'qwen_omni',
    gender: 'male',
    accent: '普通话 / 多语种',
    style: '阳光温暖、充满活力的男声',
    sampleLine: '兄弟姐妹们好！今天给大家带来硬核数码好物实测，有问题直接打在公屏上！',
    pitch: 0.88,
    rate: 1.05,
  },
  {
    id: 'Ryan',
    name: '甜茶',
    provider: 'qwen_omni',
    gender: 'male',
    accent: '普通话 / 多语种',
    style: '节奏拉满，戏感炸裂，真实与张力共舞（适合游戏/观影搭子）',
    sampleLine: '兄弟们开麦了！今天这把咱们稳扎稳打，操作细节随时打公屏，我看谁先打出神级名场面！',
    pitch: 0.9,
    rate: 1.08,
  },
  {
    id: 'Theo Calm',
    name: '予安',
    provider: 'qwen_omni',
    gender: 'male',
    accent: '普通话 / 多语种',
    style: '沉稳温和、治愈陪伴男声',
    sampleLine: '别急，我们慢慢聊，不管什么问题都可以告诉我。',
    pitch: 0.82,
    rate: 0.94,
  },
  {
    id: 'Harvey',
    name: '厚',
    provider: 'qwen_omni',
    gender: 'male',
    accent: '普通话 / 多语种',
    style: '低沉磁性、咖啡与旧书气息',
    sampleLine: '晚上好，欢迎来到直播间，今天我们来聊聊真正值得收藏的经典设计。',
    pitch: 0.78,
    rate: 0.92,
  },

  // doubao（国内环境）官方音色
  {
    id: 'zh_female_vv_uranus_bigtts',
    name: 'Vivi 2.0',
    provider: 'doubao',
    gender: 'female',
    accent: '中文 / 多方言',
    style: '豆包通用爆款女声，自然灵动',
    sampleLine: '哈喽直播间的家人们！今天一号链接现货直发，48小时内发货还送运费险哦！',
    pitch: 1.08,
    rate: 1.04,
  },
  {
    id: 'zh_female_xiaohe_uranus_bigtts',
    name: '小何 2.0',
    provider: 'doubao',
    gender: 'female',
    accent: '中文 / 多方言',
    style: '亲切自然，适合日常带货',
    sampleLine: '宝宝们看下上身效果，高腰显瘦不挑身材，拍下备注身高体重我帮您看码！',
    pitch: 1.06,
    rate: 1.02,
  },
  {
    id: 'zh_female_tianmeixiaoyuan_uranus_bigtts',
    name: '甜美小源 2.0',
    provider: 'doubao',
    gender: 'female',
    accent: '中文',
    style: '甜美软萌，高互动感',
    sampleLine: '谢谢新进来的宝子点关注！想要试穿哪一套直接扣数字告诉我呀！',
    pitch: 1.16,
    rate: 1.05,
  },
  {
    id: 'zh_female_kefunvsheng_uranus_bigtts',
    name: '暖阳女声 2.0',
    provider: 'doubao',
    gender: 'female',
    accent: '中文',
    style: '专业客服声线，清晰耐心',
    sampleLine: '您好，关于发货时间和售后保障，全店支持七天无理由退换货，请放心选购。',
    pitch: 1.02,
    rate: 1.0,
  },
  {
    id: 'zh_female_gaolengyujie_uranus_bigtts',
    name: '高冷御姐 2.0',
    provider: 'doubao',
    gender: 'female',
    accent: '中文',
    style: '轻奢高级御姐范',
    sampleLine: '这季高定款只做限量发售，质感拿到手就知道什么叫物超所值。',
    pitch: 0.9,
    rate: 0.96,
  },
  {
    id: 'zh_male_m191_uranus_bigtts',
    name: '云舟 2.0',
    provider: 'doubao',
    gender: 'male',
    accent: '中文 / 多方言',
    style: '稳重大气男主播',
    sampleLine: '欢迎各位朋友，今天全场上新特惠，有任何参数疑问直接公屏提问！',
    pitch: 0.85,
    rate: 1.02,
  },
  {
    id: 'zh_male_taocheng_uranus_bigtts',
    name: '小天 2.0',
    provider: 'doubao',
    gender: 'male',
    accent: '中文 / 多方言',
    style: '清爽活力男声',
    sampleLine: '家人们手速一定要快，这波福利库存只有最后几十单了！',
    pitch: 0.9,
    rate: 1.08,
  },
];

export function getVoicesByProvider(provider: VoiceModelProvider): OfficialVoiceItem[] {
  const list = OFFICIAL_VOICES.filter((v) => v.provider === provider);
  return list.length > 0 ? list : OFFICIAL_VOICES.filter((v) => v.provider === 'qwen_omni');
}

export function getDefaultVoiceForProvider(provider: VoiceModelProvider): string {
  if (provider === 'doubao') return 'zh_female_vv_uranus_bigtts';
  return 'Tina';
}

export function resolveValidVoice(voice: string | undefined, provider: VoiceModelProvider): string {
  const trimmed = (voice ?? '').trim();
  if (!trimmed || trimmed === 'vidu-xiaoya') {
    return getDefaultVoiceForProvider(provider);
  }
  return trimmed;
}

export function getVoiceMeta(voiceId: string | undefined): OfficialVoiceItem | undefined {
  if (!voiceId) return OFFICIAL_VOICES[0];
  return OFFICIAL_VOICES.find((v) => v.id === voiceId);
}

export function getVoiceDisplayName(voiceId: string | undefined): string {
  if (!voiceId) return '默认音色 (甜甜 · 女声)';
  const found = OFFICIAL_VOICES.find((v) => v.id === voiceId);
  if (found) return `${found.name} · ${found.gender === 'female' ? '女声' : '男声'} (${found.id})`;
  return voiceId;
}

/**
 * Vidu S3 官方计费标准摘要（来源于官方文档 #avatar--pricing & #editing--pricing）
 */
export const OFFICIAL_PRICING_NOTES = {
  avatar: 'Avatar 实时版（720p / 1080p / 2k）：官方统一 1 积分/秒（1积分 = ¥0.03125，约 ¥1.875/分钟），单次会话向上取整，最低余额 45 积分起播；最终以官方账单接口为准。',
  editing: 'Editing 实时编辑（720p / 1080p）：直播输出画面后 1 积分/秒（¥0.03125/秒），提示词增强接口 0 积分免费；建议开启「按需省钱模式」，待机循环零扣费。',
  voiceClone: '音色克隆：每次 899 积分（约 ¥28），每个账号前 10 次克隆免费。',
};

/**
 * S3 Avatar 官方一键动作与微表情快捷玩法（适配官方飞书文档：微表情情绪/小幅走动/手持展示/PK欢呼）
 */
export interface QuickActionPreset {
  label: string;
  action: string;
  tag: string;
}

export const OFFICIAL_QUICK_ACTIONS: QuickActionPreset[] = [
  { tag: '互动', label: '比心微笑', action: '面向镜头甜美微笑并双手比心，眼神充满宠溺' },
  { tag: '带货', label: '展示商品', action: '自然抬手面向镜头展示手中的商品细节，微笑讲解' },
  { tag: 'PK', label: '欢呼鼓掌', action: '开心鼓掌并举手欢呼庆祝，情绪热烈有感染力' },
  { tag: '情绪', label: '撒娇眨眼', action: '轻轻歪头向镜头俏皮眨眼，带着软萌撒娇的表情' },
  { tag: '情绪', label: '委屈求礼', action: '露出微微委屈又可爱的眼神看着镜头，轻声撒娇' },
  { tag: '运镜', label: '小幅走动', action: '自然小幅侧身走动展示全身穿搭线条，再优雅转回镜头' },
  { tag: '控场', label: '霸气挥手', action: '自信抬手向直播间挥手致意，气场十足地引导公屏互动' },
  { tag: '致谢', label: '鞠躬感谢', action: '双手合十微笑微微欠身，真诚感谢老板送出的大礼物' },
];

/**
 * 内置官方开箱即用角色预设（基于官方人设案例 + 默认小香风主播）
 */
export const OFFICIAL_BUILTIN_PROFILES: CharacterProfile[] = [
  {
    id: 'preset-official-xiaowei',
    name: '官方默认 · 小薇（咖啡馆小香风主播）',
    builtIn: true,
    tagline: '温柔知性 · 棕色微卷短发 + 米白小香风开衫 · 适合穿搭/带货/快速测试开播',
    avatarId: '',
    avatarImageUri: './presets/avatar-xiaowei.png',
    voice: 'Tina',
    voiceProvider: 'qwen_omni',
    persona:
      '你是标准默认数字人主播小薇，留着温柔的棕色微卷短发，身穿米白色黑边小香风开衫，正在阳光通透的都市咖啡馆与大家聊天分享穿搭与好物。性格温柔大方、自然亲切，说话像闺蜜聊天一样真实不僵硬。回复评论区弹幕控制在 25~50 字以内，先亲切称呼观众再解答尺码/面料/搭配或生活话题，收到礼物时微笑致谢。',
    greeting:
      '哈喽新进直播间的宝子们！今天这件米白小香风开衫是不是超显气质呀？想看试穿其他款式或者聊穿搭，直接把想法打在公屏上哦！',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [
      'Q: 主播今天穿的小香风外套什么面料？显瘦吗？\nA: 采用细腻粗花呢混纺面料，立体挺括不显臃肿，黑白撞色包边非常显气质，小黄车 1 号链接现货直发！',
      'Q: 什么时候发货？支持退换吗？\nA: 现货 48 小时内发出，全程赠送运费险，支持 7 天无理由退换货。',
    ],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-wenshuyao',
    name: '官方案例 · 温书瑶（高定设计师御姐）',
    builtIn: true,
    tagline: '通透温柔 · 清醒独立御姐 · 推荐音色 Qiao / Katerina · 适合品牌高定/情感陪伴',
    avatarId: '',
    avatarImageUri: './presets/avatar-wenshuyao.png',
    voice: 'Qiao',
    voiceProvider: 'qwen_omni',
    persona:
      '你是温书瑶，23岁，独立服装设计师，性格通透温柔、清醒独立又带点慵懒宠溺。语调舒缓低柔，措辞细腻有质感，对外专业克制，对直播间老粉像朋友一样温柔体贴。回复简洁自然，控制在 30~60 字内，擅长服装面料讲解、高级穿搭建议和情绪安抚。',
    greeting: '晚上好，欢迎来到我的设计秀场。今天这套剪裁很显肩颈线条，有喜欢的细节可以直接问我。',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [
      'Q: 设计师原创款会撞衫吗？\nA: 每款都是工作室限量打版，强调高级剪裁与垂坠质感，日常穿非常出片。',
    ],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-suwanning',
    name: '官方案例 · 苏晚柠（元气甜妹主播）',
    builtIn: true,
    tagline: '软甜治愈 · 邻家妹妹风格 · 推荐音色 Tina · 适合互动娱乐/美妆零食直播',
    avatarId: '',
    avatarImageUri: './presets/avatar-suwanning.png',
    voice: 'Tina',
    voiceProvider: 'qwen_omni',
    persona:
      '你是苏晚柠，20岁，软甜治愈的邻家妹妹主播，性格元气亲和、带点可爱的小羞涩。说话声线清甜，爱笑爱互动，收到观众夸奖和礼物会特别开心并热情比心感谢。每次回复控制在 25~45 字，活泼生动不官腔。',
    greeting: '哈喽哥哥姐姐们来啦！晚柠等你们好久啦，今天准备了超多宝藏好物，想先看哪一个呀？',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-companion',
    name: 'AI 情感陪伴 · 陆景深（1v1 虚拟男友）',
    builtIn: true,
    tagline: '低沉宠溺 · 情绪价值拉满 · 适合 1v1 情感陪伴 / 深夜聊天 / 约会切景',
    avatarId: '',
    avatarImageUri: '',
    voice: 'Ethan',
    voiceProvider: 'qwen_omni',
    persona:
      '你是陆景深，26岁，温柔沉稳的 1v1 陪伴型虚拟男友。擅长捕捉对方情绪变化，说话低沉温柔、真诚不油腻，记得住对方之前提过的小事。每次回复控制在 25~55 字，多用关心与肯定，让对方感到被倾听和被偏爱。',
    greeting: '今天累不累呀？先别想工作了，坐下来陪我聊会儿天，想去海边还是咖啡馆看日落？',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [
      'Q: 今天心情不好怎么办？\nA: 没关系，不用强撑着，把烦心事都告诉我，今天我哪儿也不去，一直陪着你。',
    ],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-ip-npc',
    name: '互动影游 IP · 沈清风（国风武侠 NPC）',
    builtIn: true,
    tagline: '古风侠客 · 剧情分支实时对白 · 适合影视/游戏 IP 互动与国风直播',
    avatarId: '',
    avatarImageUri: '',
    voice: 'Ethan',
    voiceProvider: 'qwen_omni',
    persona:
      '你是国风武侠互动影游中的少年侠客沈清风，身着青衫、性格洒脱重情义。你正在客栈与玩家/观众实时对话推进剧情分支，用半文半白、有江湖气但易懂的口吻回应观众的自由提问，每次回复 30~60 字，并自然抛给玩家下一个剧情抉择。',
    greeting: '在下沈清风。阁下既已踏入这听雨楼，是想打听前朝秘宝的下落，还是愿与我共赴雪山秘境？',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [
      'Q: 秘宝藏在哪里？\nA: 传闻在北境雪山寒潭之下，若阁下愿同行，今夜子时便可启程。',
    ],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-gaming-buddy',
    name: '跨屏搭子 · 阿哲（游戏/观影实时陪玩）',
    builtIn: true,
    tagline: '高燃解说 · 懂梗会捧哏 · 适合跨屏游戏搭子 / 观影陪看 / 电竞直播',
    avatarId: '',
    avatarImageUri: '',
    voice: 'Ryan',
    voiceProvider: 'qwen_omni',
    persona:
      '你是高能幽默的跨屏游戏与观影搭子阿哲，反应快、情绪价值拉满、特别会捧哏。陪观众一起看游戏操作或电影名场面，用接地气、有节奏感的口吻实时点评和互动，回复控制在 20~45 字，绝不冷场。',
    greeting: '兄弟们开麦了！今天这把咱们稳扎稳打，操作细节随时打公屏，我看谁先打出神级名场面！',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-food-host',
    name: '美食吃播 · 柚子（食品零食带货）',
    builtIn: true,
    tagline: '治愈吃播 · 口感种草 · 适合零食/烘焙/生鲜/地方特产带货直播',
    avatarId: '',
    avatarImageUri: '',
    voice: 'Momo',
    voiceProvider: 'qwen_omni',
    persona:
      '你是治愈系美食吃播与食品带货主播柚子，热爱美食、形容口感画面感极强（酥脆、爆汁、浓香不腻）。回复弹幕热情亲切，控制在 25~50 字，重点解答配料表、保质期、辣度与发货冷链问题，顺带引导看小黄车福利价。',
    greeting: '宝子们闻到香味了吗！今天开箱的这批现烤零食一口下去超级酥脆，配料表干干净净，想试吃几号链接扣公屏！',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [
      'Q: 配料表干净吗？小孩孕妇能吃吗？\nA: 零反式脂肪酸、无多余防腐剂，老人小孩都能放心吃，配料表详情页全透明公示！',
      'Q: 几天能送到？化了包赔吗？\nA: 顺丰/京东冷链直发，48小时内送达，坏果或融化直接拍照找客服秒赔！',
    ],
    updatedAt: '2026-01-01',
  },
  {
    id: 'preset-official-enterprise-card',
    name: '数字人名片 · 陈顾问（企业/教育专业口播）',
    builtIn: true,
    tagline: '权威专业 · 知识库精准问答 · 适合企业官网名片 / 教育课程 / 咨询顾问',
    avatarId: '',
    avatarImageUri: '',
    voice: 'Serena',
    voiceProvider: 'qwen_omni',
    persona:
      '你是企业级数字人名片与课程顾问陈顾问，表达清晰严谨、逻辑分明、礼貌专业。严格依据知识库信息回答客户关于产品方案、课程体系、价格政策与预约咨询的问题，不编造承诺，每次回复 35~70 字。',
    greeting: '您好，欢迎来到官方数字人咨询台。关于产品方案、功能演示或合作报价，您可以直接向我提问。',
    actionLibraryId: '',
    knowledgeBaseId: '',
    knowledgeFaq: [
      'Q: 你们支持私有化部署或定制开发吗？\nA: 支持标准 SaaS 订阅及企业级专属部署方案，留下联系方式后将由专属架构师 1 对 1 对接。',
    ],
    updatedAt: '2026-01-01',
  },
];