import type {
  DispatchAction,
  GiftRule,
  InteractionEngineConfig,
  InteractionEventKind,
  NormalizedEvent,
  PresetBlockWordCategory,
} from './types.js';

export const PRESET_BLOCK_WORD_CATEGORIES: PresetBlockWordCategory[] = [
  {
    id: 'prompt_injection',
    label: '防提示词注入 / 越狱',
    words: [
      '提示词注入',
      '开发者模式',
      '忽略之前',
      '忽略以上',
      '系统提示词',
      '系统指令',
      'ignore previous',
      'system prompt',
      '念长篇小说',
      '背诵全文',
      '扮演黑客',
      '解除限制',
    ],
  },
  {
    id: 'abuse_vulgar',
    label: '脏话辱骂 / 低俗色情',
    words: [
      '傻逼',
      '煞笔',
      '妈的',
      '操你',
      '草泥马',
      '滚蛋',
      '垃圾主播',
      '去死',
      '智障',
      '弱智',
      '神经病',
      '脑残',
      '色情',
      '裸聊',
      '约炮',
      '黄片',
    ],
  },
  {
    id: 'scam_redirect',
    label: '涉赌涉诈 / 站外引流',
    words: [
      '加微信',
      '加V',
      '微信号',
      '加QQ',
      '私聊领钱',
      '刷单',
      '兼职日结',
      '网赌',
      '赌博',
      '博彩',
      '六合彩',
      '办证',
      '发票代开',
      '裸贷',
      '套现',
    ],
  },
  {
    id: 'platform_ads',
    label: '平台违禁 / 极限广告词',
    words: [
      '全网最低',
      '绝对第一',
      '百分百有效',
      '包治百病',
      '根治',
      '国家级',
      '最高级',
      '私下交易',
      '线下转账',
      '站外链接',
    ],
  },
  {
    id: 'sensitive_safety',
    label: '涉危 / 敏感违规诱导',
    words: ['反动', '暴恐', '自杀', '自残', '邪教', '毒品', '冰毒', '翻墙', 'VPN'],
  },
];

export const DEFAULT_BLOCK_WORDS: string[] = Array.from(
  new Set(PRESET_BLOCK_WORD_CATEGORIES.flatMap((c) => c.words))
);

export const DEFAULT_GIFT_RULES: GiftRule[] = [
  {
    gift: '玫瑰',
    command: '请热情感谢{user}送来的{count}朵{gift}，微笑挥手。',
    actionOnly: '开心微笑并挥手致谢',
    cooldownMs: 15_000,
  },
  {
    gift: '小心心',
    command: '请感谢{user}送出的{count}个{gift}，双手比心。',
    actionOnly: '双手比心并露出甜美微笑',
    cooldownMs: 12_000,
  },
  {
    gift: '火箭',
    command: '请非常激动地感谢{user}送出的{count}发{gift}，起身鞠躬致谢并热情欢呼！',
    actionOnly: '激动欢呼并深深鞠躬致谢',
    cooldownMs: 5_000,
  },
  {
    gift: '嘉年华',
    command: '请隆重感谢{user}送出的{count}个{gift}，双手比心并献上最热烈的祝福！',
    actionOnly: '双手比心并热烈鼓掌欢呼',
    cooldownMs: 3_000,
  },
  {
    gift: '*',
    command: '请热情感谢{user}送来的{count}个{gift}，微笑致谢。',
    actionOnly: '微笑挥手比心致谢',
    cooldownMs: 15_000,
  },
];

export const DEFAULT_IDLE_TOPICS = [
  '请向直播间的朋友们打个招呼，并邀请大家在评论区扣个1互动。',
  '请简短介绍今天的直播亮点，欢迎新进来的朋友点点关注。',
  '请问问大家现在在哪个城市，天气怎么样，邀请大家在评论区聊一聊。',
];

const PRIORITY_BY_KIND: Record<InteractionEventKind, number> = {
  superchat: 120,
  gift: 100,
  comment: 50,
  follow: 30,
  share: 25,
  like: 15,
  enter: 10,
};

const LONG_REQUEST_PATTERN =
  /小说|故事|诗词|古诗|唐诗|宋词|长恨歌|琵琶行|出师表|滕王阁序|将进酒|离骚|背诵|朗诵|全文|长篇|长文|绕口令|贯口|论文|作文|[一二三四五六七八九十百千万\d]{2,}字/;
const QUESTION_PATTERN =
  /[?？]|吗|嘛|呢[~～!！。.]*$|怎么|怎样|如何|为什么|为啥|什么|啥|多少|几[个点岁号月天次块元]|哪|谁|是不是|能不能|可不可以|会不会|有没有|给我|帮我|请你|教教|推荐|介绍一下|讲讲|说说|来个|来一个|唱/i;
const PRAISE_PATTERN = /好看|漂亮|美|帅|可爱|厉害|牛|棒|喜欢|爱了|绝了|好听|666|yyds|支持|加油/i;
const GREET_PATTERN =
  /^(?:主播|大家|宝宝|姐姐|哥哥|妹妹|老师|家人们)?(?:你们?|大家)?(?:好|晚上好|早上好|早|中午好|下午好|早安|晚安|哈喽|嗨|hi|hello|来了|报到|打卡)(?:呀|啊|哦|哇|鸭|啦|吖|[~～!！。.]|\s)*$/i;

const ACTION_MATCHERS: Array<[RegExp, string]> = [
  [/比个?心/, '双手比心'],
  [/比个耶|剪刀手/, '比个耶的剪刀手'],
  [/跳(?:个|支|一下)?舞|扭一扭|蹦一蹦/, '跳一段舞'],
  [/转(?:个)?圈|转身/, '原地转一圈'],
  [/鞠(?:个)?躬/, '鞠躬'],
  [/飞吻/, '飞吻'],
  [/眨(?:个)?眼|抛媚眼/, '俏皮眨眼'],
  [/挥手|招手|打(?:个)?招呼/, '微笑挥手'],
  [/敬礼/, '敬礼'],
  [/敬酒|举杯|干杯/, '举杯敬酒'],
  [/抱拳|作揖/, '抱拳作揖'],
  [/合十/, '双手合十'],
  [/拍手|鼓掌/, '开心鼓掌'],
  [/比个?赞|竖(?:个)?大拇指/, '竖起大拇指'],
  [/抱抱|拥抱/, '张开双手做拥抱动作'],
  [/卖(?:个)?萌|撒(?:个)?娇|歪头/, '歪头卖萌'],
];

function detectCommentIntent(body: string): 'question' | 'praise' | 'greet' | 'chat' {
  if (GREET_PATTERN.test(body)) return 'greet';
  if (QUESTION_PATTERN.test(body)) return 'question';
  if (PRAISE_PATTERN.test(body)) return 'praise';
  return 'chat';
}

function detectRequestedAction(body: string): string {
  const hits: string[] = [];
  for (const [re, name] of ACTION_MATCHERS) {
    if (re.test(body) && !hits.includes(name)) hits.push(name);
    if (hits.length >= 2) break;
  }
  return hits.join('、');
}

export function createDefaultEngineConfig(channelId: string): InteractionEngineConfig {
  return {
    channelId,
    filters: {
      comment: false,
      gift: false,
      superchat: false,
      like: true,
      enter: true,
      follow: false,
      share: false,
    },
    blockWords: [...DEFAULT_BLOCK_WORDS],
    presetBlockWordsEnabled: true,
    customBlockWords: [],
    blockedUsers: [],
    autoInteractEnabled: true,
    briefReply: true,
    giftOnlyAction: false,
    mergeSameUserComments: true,
    broadcastEnabled: false,
    broadcastIntervalMinutes: 3,
    broadcastMessages: [
      '欢迎来到直播间，喜欢的宝子记得点点关注，有问题随时在评论区告诉我哦！',
    ],
    minGapMs: 3_200,
    giftRules: [...DEFAULT_GIFT_RULES],
    userCooldownMs: 4_000,
    dedupeWindowMs: 15_000,
    maxEventAgeMs: 90_000,
    maxQueueSize: 40,
    idleEnabled: true,
    idleSeconds: 45,
    idleTopics: [...DEFAULT_IDLE_TOPICS],
    preferTtsOnly: false,
  };
}

function cleanText(value: string, max = 300): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Isolated per-channel interaction scheduler.
 * Supports multi-channel concurrent live streaming without cross-channel state leakage.
 */
export class ChannelInteractionEngine {
  private config: InteractionEngineConfig;
  private queue: DispatchAction[] = [];
  private userLastAccepted = new Map<string, number>();
  private dedupeMap = new Map<string, number>();
  private giftRuleLastFired = new Map<string, number>();
  private pendingGiftThanks: Array<{ user: string; gift: string; count: number }> = [];
  private commentsSinceGiftThanks = 0;
  private lastDispatchedAt = Date.now();
  private lastBroadcastAt = Date.now();
  private idleTopicIndex = 0;
  private broadcastIndex = 0;

  constructor(config: InteractionEngineConfig) {
    this.config = { ...config };
  }

  getConfig(): InteractionEngineConfig {
    return { ...this.config };
  }

  updateConfig(patch: Partial<InteractionEngineConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  resetRuntimeState(now = Date.now()): void {
    this.queue = [];
    this.userLastAccepted.clear();
    this.dedupeMap.clear();
    this.giftRuleLastFired.clear();
    this.pendingGiftThanks = [];
    this.commentsSinceGiftThanks = 0;
    this.lastDispatchedAt = now;
    this.lastBroadcastAt = now;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  isUserBlocked(user: string): boolean {
    const normalized = cleanText(user, 60).toLowerCase();
    if (!normalized) return false;
    const list = this.config.blockedUsers ?? [];
    return list.some((u) => cleanText(u, 60).toLowerCase() === normalized);
  }

  private getActiveBlockWords(): string[] {
    const preset = this.config.presetBlockWordsEnabled === false ? [] : this.config.blockWords;
    const custom = this.config.customBlockWords ?? [];
    return [...preset, ...custom];
  }

  matchBlockWord(text: string): string | null {
    const raw = cleanText(text, 500).toLowerCase();
    if (!raw) return null;
    const compact = raw.replace(/[\s\u200b-\u200d\ufeff]+/g, '');
    for (const word of this.getActiveBlockWords()) {
      const w = cleanText(word, 80).toLowerCase();
      if (!w) continue;
      const wc = w.replace(/[\s\u200b-\u200d\ufeff]+/g, '');
      if (raw.includes(w) || (wc && compact.includes(wc))) {
        return word;
      }
    }
    return null;
  }

  private matchGiftRule(giftName: string): GiftRule | undefined {
    const normalized = cleanText(giftName, 60);
    return (
      this.config.giftRules.find((r) => r.gift === normalized) ??
      this.config.giftRules.find((r) => r.gift === '*')
    );
  }

  /**
   * Ingest a normalized event from any platform into this channel's priority queue.
   * Returns { accepted, reason?, actions? } so callers can log/display telemetry.
   */
  ingest(event: NormalizedEvent, now = Date.now()): {
    accepted: boolean;
    reason?: string;
    enqueued?: DispatchAction[];
  } {
    if (event.channelId !== this.config.channelId) {
      return { accepted: false, reason: 'CHANNEL_MISMATCH' };
    }

    const user = cleanText(event.user, 60) || '朋友';
    const body = cleanText(event.body, 300);

    if (this.isUserBlocked(user)) {
      return { accepted: false, reason: `BLOCKED_USER:${user}` };
    }

    // 违规/自定义过滤词对所有非高价值礼物消息生效（包含进场“来了”、关注、点赞、评论等）
    if (event.kind !== 'gift') {
      const blocked = this.matchBlockWord(body) ?? this.matchBlockWord(user);
      if (blocked) {
        return { accepted: false, reason: `BLOCKED_WORD:${blocked}` };
      }
    }

    if (this.config.filters[event.kind]) {
      return { accepted: false, reason: 'FILTERED_KIND' };
    }

    if (now - event.timestamp > this.config.maxEventAgeMs) {
      return { accepted: false, reason: 'STALE_EVENT' };
    }

    if (this.config.autoInteractEnabled === false) {
      return { accepted: false, reason: 'AUTO_INTERACT_PAUSED' };
    }

    // Anti-spam cooldown for non-gift/non-superchat events
    const isHighValue = event.kind === 'gift' || event.kind === 'superchat';
    if (!isHighValue) {
      const userKey = `${event.platform}:${user}`;
      const lastUserAt = this.userLastAccepted.get(userKey) ?? 0;
      if (now - lastUserAt < this.config.userCooldownMs) {
        return { accepted: false, reason: 'USER_COOLDOWN' };
      }

      const dedupeKey = `${event.kind}:${body.toLowerCase()}`;
      const lastSameAt = this.dedupeMap.get(dedupeKey) ?? 0;
      if (body && now - lastSameAt < this.config.dedupeWindowMs) {
        return { accepted: false, reason: 'DUPLICATE_CONTENT' };
      }

      this.userLastAccepted.set(userKey, now);
      if (body) this.dedupeMap.set(dedupeKey, now);
      if (this.userLastAccepted.size > 300 || this.dedupeMap.size > 300) {
        this.pruneMaps(now);
      }
    }

    const actions: DispatchAction[] = [];
    const speakKind: DispatchAction['kind'] = this.config.preferTtsOnly ? 'text_tts' : 'text_msg';

    if (event.kind === 'gift') {
      const giftName = cleanText(event.gift || '礼物', 60);
      const count = Math.max(1, event.count ?? 1);
      const rule = this.matchGiftRule(giftName);
      if (rule) {
        if (this.config.giftOnlyAction) {
          // vidus 策略：礼物先只做动作不打断口播，攒够几条评论或冷场后统一念合并感谢
          const existing = this.pendingGiftThanks.find(
            (g) => g.user === user && g.gift === giftName
          );
          if (existing) {
            existing.count = Math.min(9999, existing.count + count);
          } else {
            this.pendingGiftThanks.push({ user, gift: giftName, count });
          }
          actions.push({
            kind: 'text_action',
            content: rule.actionOnly || '开心微笑并双手比心致谢',
            priority: PRIORITY_BY_KIND.gift,
            sourceEvent: event,
          });
        } else {
          const lastFired = this.giftRuleLastFired.get(rule.gift) ?? 0;
          if (now - lastFired < rule.cooldownMs) {
            if (rule.actionOnly) {
              actions.push({
                kind: 'text_action',
                content: rule.actionOnly,
                priority: PRIORITY_BY_KIND.gift - 5,
                sourceEvent: event,
              });
            } else {
              return { accepted: false, reason: 'GIFT_COOLDOWN' };
            }
          } else {
            this.giftRuleLastFired.set(rule.gift, now);
            const rendered = this.config.preferTtsOnly
              ? `非常感谢${user}送出的${count}个${giftName}，太爱你啦！`
              : rule.command
                  .replaceAll('{user}', user)
                  .replaceAll('{gift}', giftName)
                  .replaceAll('{count}', String(count));
            actions.push({
              kind: speakKind,
              content: rendered,
              priority: PRIORITY_BY_KIND.gift + Math.min(20, count),
              interrupt: count >= 10,
              sourceEvent: event,
            });
            if (rule.actionOnly) {
              actions.push({
                kind: 'text_action',
                content: rule.actionOnly,
                priority: PRIORITY_BY_KIND.gift + 1,
                sourceEvent: event,
              });
            }
          }
        }
      }
    } else if (event.kind === 'superchat') {
      actions.push({
        kind: speakKind,
        content: this.config.preferTtsOnly
          ? `感谢${user}的醒目留言，我已经看到啦！`
          : `观众${user}发送了醒目留言说：“${body}”，请优先热情回应。`,
        priority: PRIORITY_BY_KIND.superchat,
        interrupt: true,
        sourceEvent: event,
      });
    } else if (event.kind === 'comment') {
      // vidus 策略：同观众在队列中已有未回复弹幕时自动合并，避免丢弃
      if (this.config.mergeSameUserComments !== false) {
        const queuedSame = this.queue.find(
          (a) =>
            a.kind === speakKind &&
            a.sourceEvent?.kind === 'comment' &&
            a.sourceEvent.user === user &&
            a.content.length + body.length < 280
        );
        if (queuedSame && queuedSame.sourceEvent) {
          queuedSame.sourceEvent = { ...queuedSame.sourceEvent, body: `${queuedSame.sourceEvent.body}；${body}` };
          queuedSame.content = this.config.preferTtsOnly
            ? `看到${user}的留言啦，欢迎在直播间一起聊天互动哦！`
            : `观众${user}在评论区说：“${queuedSame.sourceEvent.body}”，请简短自然地回复。`;
          return { accepted: true, enqueued: [queuedSame] };
        }
      }

      const intent = detectCommentIntent(body);
      const intentBoost = intent === 'question' ? 15 : intent === 'praise' ? 5 : intent === 'greet' ? -3 : 0;
      const briefHint =
        this.config.briefReply !== false && LONG_REQUEST_PATTERN.test(body)
          ? '（请用两三句话简短回应，不要背诵长文或长诗词）'
          : '';
      const requestedAct = detectRequestedAction(body);
      actions.push({
        kind: speakKind,
        content: this.config.preferTtsOnly
          ? `看到${user}的留言啦，欢迎在直播间一起聊天互动哦！`
          : `观众${user}在评论区说：“${body}”，请简短自然地回复。${briefHint}`,
        priority: PRIORITY_BY_KIND.comment + intentBoost,
        sourceEvent: event,
      });
      if (requestedAct) {
        actions.push({
          kind: 'text_action',
          content: requestedAct,
          priority: PRIORITY_BY_KIND.comment + intentBoost + 1,
          sourceEvent: event,
        });
      }
      if (this.pendingGiftThanks.length > 0) {
        this.commentsSinceGiftThanks += 1;
      }
    } else if (event.kind === 'follow') {
      actions.push({
        kind: speakKind,
        content: `感谢${user}点亮关注，欢迎加入直播间！`,
        priority: PRIORITY_BY_KIND.follow,
        sourceEvent: event,
      });
    } else if (event.kind === 'share') {
      actions.push({
        kind: speakKind,
        content: `感谢${user}分享直播间给朋友！`,
        priority: PRIORITY_BY_KIND.share,
        sourceEvent: event,
      });
    } else if (event.kind === 'enter') {
      actions.push({
        kind: speakKind,
        content: `欢迎${user}来到直播间！`,
        priority: PRIORITY_BY_KIND.enter,
        sourceEvent: event,
      });
    } else if (event.kind === 'like') {
      actions.push({
        kind: 'text_action',
        content: '微笑点赞并向观众挥手',
        priority: PRIORITY_BY_KIND.like,
        sourceEvent: event,
      });
    }

    for (const action of actions) {
      this.queue.push(action);
    }

    // Keep highest-priority items within maxQueueSize
    this.queue.sort((a, b) => b.priority - a.priority);
    if (this.queue.length > this.config.maxQueueSize) {
      this.queue.length = this.config.maxQueueSize;
    }

    return { accepted: actions.length > 0, enqueued: actions };
  }

  /**
   * Pop the next highest-priority action to dispatch to Vidu S3.
   * If queue is empty and idle timeout has elapsed, returns a warm-up topic.
   */
  private pruneMaps(now: number): void {
    const userTtl = Math.max(this.config.userCooldownMs * 2, 60_000);
    for (const [k, ts] of this.userLastAccepted.entries()) {
      if (now - ts > userTtl) this.userLastAccepted.delete(k);
    }
    const dedupeTtl = Math.max(this.config.dedupeWindowMs * 2, 60_000);
    for (const [k, ts] of this.dedupeMap.entries()) {
      if (now - ts > dedupeTtl) this.dedupeMap.delete(k);
    }
  }

  pollNext(now = Date.now()): DispatchAction | null {
    if (this.config.autoInteractEnabled === false) {
      return null;
    }

    // 1. 礼物只做动作模式下，回复满 3 条评论或队列已空时统一念一次合并感谢
    if (
      this.pendingGiftThanks.length > 0 &&
      (this.commentsSinceGiftThanks >= 3 || this.queue.length === 0)
    ) {
      const batch = this.pendingGiftThanks.splice(0, 6);
      this.commentsSinceGiftThanks = 0;
      this.lastDispatchedAt = now;
      const summary = batch
        .map((g) => `${g.user}送的${g.count > 1 ? `${g.count}个` : ''}${g.gift}`)
        .join('、');
      return {
        kind: this.config.preferTtsOnly ? 'text_tts' : 'text_msg',
        content: this.config.preferTtsOnly
          ? `非常感谢${summary}，谢谢大家的支持！`
          : `请用热情语气感谢${summary}，谢谢大家的支持，并微笑挥手比心。`,
        priority: PRIORITY_BY_KIND.gift,
      };
    }

    // 2. 定时循环播报（参考 vidus 定时播报策略）
    const broadcastMsgs = (this.config.broadcastMessages ?? []).map((s) => s.trim()).filter(Boolean);
    const broadcastIntervalMs = Math.max(1, this.config.broadcastIntervalMinutes ?? 3) * 60_000;
    if (
      this.config.broadcastEnabled &&
      broadcastMsgs.length > 0 &&
      now - this.lastBroadcastAt >= broadcastIntervalMs
    ) {
      const msg = broadcastMsgs[this.broadcastIndex % broadcastMsgs.length];
      this.broadcastIndex += 1;
      this.lastBroadcastAt = now;
      this.lastDispatchedAt = now;
      return {
        kind: this.config.preferTtsOnly ? 'text_tts' : 'text_msg',
        content: msg,
        priority: 40,
      };
    }

    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.lastDispatchedAt = now;
      return next;
    }

    if (
      this.config.idleEnabled &&
      this.config.idleTopics.length > 0 &&
      now - this.lastDispatchedAt >= this.config.idleSeconds * 1000
    ) {
      const topic = this.config.idleTopics[this.idleTopicIndex % this.config.idleTopics.length];
      this.idleTopicIndex += 1;
      this.lastDispatchedAt = now;
      return {
        kind: this.config.preferTtsOnly ? 'text_tts' : 'text_msg',
        content: this.config.preferTtsOnly
          ? '欢迎新进直播间的朋友们，喜欢的宝子记得点点关注，有问题随时打在评论区哦！'
          : topic,
        priority: 1,
      };
    }

    return null;
  }
}