import type { PlatformDomRule, PlatformId } from './types.js';

/**
 * Default platform scraping & API adapter rules.
 * Can be hot-updated from Cloudflare KV without shipping a new desktop binary.
 */
export const DEFAULT_PLATFORM_RULES: Record<PlatformId, PlatformDomRule> = {
  douyin: {
    platform: 'douyin',
    name: '抖音直播',
    region: 'cn',
    defaultUrl: 'https://live.douyin.com/',
    transport: 'dom',
    version: '2026.12.2',
    selectors: {
      roots: [
        '.webcast-chatroom___list',
        '.webcast-chatroom___items',
        '[data-e2e="chatroom-message-list"]',
        '[data-e2e="chat-message-list"]',
      ],
      rows: '.webcast-chatroom___item,[data-e2e="chat-message"],[data-e2e="chatroom-message"]',
      user: '[data-e2e="chat-message-user"],[data-e2e="chatroom-message-user"],.webcast-chatroom___user-name',
      body: '[data-e2e="chat-message-text"],[data-e2e="chatroom-message-text"],[class*="comment-content"]',
      gift: '[data-e2e="gift-name"],[class*="gift-name"]',
      count: '[data-e2e="gift-count"],[class*="gift-count"]',
    },
  },
  wechat_channels: {
    platform: 'wechat_channels',
    name: '视频号直播',
    region: 'cn',
    defaultUrl: 'https://channels.weixin.qq.com/platform/live/liveBuild',
    transport: 'dom',
    version: '2026.12.2',
    selectors: {
      roots: [
        '.live-message-list',
        '.message-list-container',
        '[class*="live-comment-list"]',
        '[class*="comment-list"]',
        '[class*="chat-list"]',
        '[class*="message-list"]',
      ],
      rows: '.live-message-item,.message-item,[class*="live-comment-item"],[class*="comment-item"],[class*="msg-item"]',
      user: '.message-username,.user-name,[class*="nickname"],[class*="user-name"],[class*="author"]',
      body: '.message-content,.comment-text,[class*="msg-content"],[class*="comment-content"],[class*="content"]',
      gift: '[class*="gift-name"],[class*="giftName"]',
      count: '[class*="gift-count"],[class*="giftCount"]',
    },
  },
  kuaishou: {
    platform: 'kuaishou',
    name: '快手直播',
    region: 'cn',
    defaultUrl: 'https://live.kuaishou.com/',
    transport: 'dom',
    version: '2026.12.1',
    selectors: {
      roots: ['.chat-history', '[class*="chat-list"]'],
      rows: '.chat-info,[class*="chat-item"]',
      user: '.username,[class*="user-name"]',
      body: '.comment,[class*="comment-text"]',
      gift: '[class*="gift-name"]',
    },
  },
  xiaohongshu: {
    platform: 'xiaohongshu',
    name: '小红书直播',
    region: 'cn',
    defaultUrl: 'https://ark.xiaohongshu.com/',
    transport: 'dom',
    version: '2026.12.1',
    selectors: {
      roots: ['[class*="comment-list"]', '[class*="message-list"]'],
      rows: '[class*="comment-item"],[class*="message-item"]',
      user: '[class*="nickname"],[class*="user-name"]',
      body: '[class*="content"],[class*="text"]',
    },
  },
  bilibili: {
    platform: 'bilibili',
    name: 'B站直播',
    region: 'cn',
    defaultUrl: 'https://live.bilibili.com/',
    transport: 'dom',
    version: '2026.12.1',
    selectors: {
      roots: ['#chat-items', '.chat-history-list'],
      rows: '.chat-item.danmaku-item,.chat-item.gift-item',
      user: '.user-name',
      body: '.danmaku-content',
      gift: '.gift-name',
    },
  },
  taobao: {
    platform: 'taobao',
    name: '淘宝直播',
    region: 'cn',
    defaultUrl: 'https://liveplatform.taobao.com/',
    transport: 'dom',
    version: '2026.12.1',
    selectors: {
      roots: ['[class*="commentList"]', '[class*="chatList"]'],
      rows: '[class*="commentItem"],[class*="chatItem"]',
      user: '[class*="nick"],[class*="author"]',
      body: '[class*="content"],[class*="msg"]',
    },
  },
  tiktok: {
    platform: 'tiktok',
    name: 'TikTok LIVE',
    region: 'global',
    defaultUrl: 'https://www.tiktok.com/live',
    transport: 'dom',
    version: '2026.12.1',
    selectors: {
      roots: ['[data-e2e="chat-message-list"]', '[class*="DivChatMessageList"]'],
      rows: '[data-e2e="chat-message"],[class*="DivChatMessage"]',
      user: '[data-e2e="message-owner-name"],[class*="SpanNickName"]',
      body: '[class*="DivComment"],[data-e2e="chat-message-text"]',
    },
  },
  youtube: {
    platform: 'youtube',
    name: 'YouTube Live',
    region: 'global',
    defaultUrl: 'https://studio.youtube.com/',
    transport: 'api',
    version: '2026.12.1',
    selectors: {
      roots: ['yt-live-chat-item-list-renderer #items'],
      rows: 'yt-live-chat-text-message-renderer,yt-live-chat-paid-message-renderer',
      user: '#author-name',
      body: '#message',
    },
  },
  twitch: {
    platform: 'twitch',
    name: 'Twitch',
    region: 'global',
    defaultUrl: 'https://www.twitch.tv/',
    transport: 'api',
    version: '2026.12.1',
    selectors: {
      roots: ['.chat-scrollable-area__message-container'],
      rows: '.chat-line__message',
      user: '.chat-author__display-name',
      body: '[data-a-target="chat-line-message-body"]',
    },
  },
  custom: {
    platform: 'custom',
    name: '自定义平台',
    region: 'cn',
    defaultUrl: 'about:blank',
    transport: 'dom',
    version: '2026.12.1',
  },
};

export function mergeHotPlatformRules(
  overrides: Partial<Record<PlatformId, Partial<PlatformDomRule>>>
): Record<PlatformId, PlatformDomRule> {
  const merged = { ...DEFAULT_PLATFORM_RULES };
  for (const [key, patch] of Object.entries(overrides) as Array<[PlatformId, Partial<PlatformDomRule>]>) {
    if (!patch || !merged[key]) continue;
    merged[key] = {
      ...merged[key],
      ...patch,
      selectors: patch.selectors
        ? { ...merged[key].selectors, ...patch.selectors } as PlatformDomRule['selectors']
        : merged[key].selectors,
    };
  }
  return merged;
}