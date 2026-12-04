import type { PlatformDomRule } from '@vidus3/interaction-engine';

/**
 * Generates the self-contained DOM observer script injected into each channel's
 * isolated collector BrowserWindow.
 * Includes the battle-tested Douyin multi-selector + structural fallback + bottom
 * notice bar recognizer ported from vidus/extension/douyin.js, alongside generic
 * multi-platform support for TikTok, WeChat Channels, Kuaishou, YouTube, Twitch.
 */
export function buildDomCollectorScript(channelId: string, rule: PlatformDomRule): string {
  const serializedRule = JSON.stringify(rule);
  const serializedChannelId = JSON.stringify(channelId);

  return `(() => {
    if (window.__VIDUS3_COLLECTOR_ACTIVE__) return;
    window.__VIDUS3_COLLECTOR_ACTIVE__ = true;

    const CHANNEL_ID = ${serializedChannelId};
    const RULE = ${serializedRule};
    const seen = new Set();
    const seenOrder = [];
    const MAX_SEEN = 1500;
    const recentNotice = new Map();

    const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
    const content = (node) => clean(node?.innerText || node?.textContent);

    function contentWithAlt(node) {
      if (!node) return '';
      if (!node.querySelector?.('img[alt],img[title],[aria-label]')) return content(node);
      const clone = node.cloneNode(true);
      clone.querySelectorAll('img[alt],img[title],[aria-label]').forEach((el) => {
        const label = el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('aria-label') || '';
        if (label) el.replaceWith(' ' + label + ' ');
      });
      return clean(clone.textContent);
    }

    const visible = (el) =>
      !!el &&
      el.nodeType === 1 &&
      el.isConnected &&
      typeof el.getClientRects === 'function' &&
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== 'hidden';

    function emit(kind, user, text, extra) {
      const payload = {
        id: 'dom_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        channelId: CHANNEL_ID,
        platform: RULE.platform,
        kind,
        user: clean(user) || '观众',
        text: clean(text),
        timestamp: Date.now(),
        ...(extra || {}),
      };
      if (window.__vidus3Collector && typeof window.__vidus3Collector.emitEvent === 'function') {
        window.__vidus3Collector.emitEvent(payload);
      }
    }

    function markSeen(sig) {
      if (seen.has(sig)) return false;
      seen.add(sig);
      seenOrder.push(sig);
      if (seenOrder.length > MAX_SEEN) {
        const old = seenOrder.shift();
        if (old) seen.delete(old);
      }
      return true;
    }

    // ==================== Douyin High-Tolerance Recognizer ====================
    const DY_ROOTS = [
      '.webcast-chatroom___list',
      '.webcast-chatroom___items',
      '[data-e2e="chatroom-message-list"]',
      '[data-e2e="chat-message-list"]',
      '[data-e2e="chatroom-list"]',
      '[class*="chatroom-message-list"]',
      '[class*="chatroomMessageList"]',
    ];
    const DY_ROWS =
      '.webcast-chatroom___item,[data-e2e="chat-message"],[data-e2e="chatroom-message"],[class*="chatroom-message-item"]';
    const DY_NAMES =
      '[data-e2e="chat-message-user"],[data-e2e="chatroom-message-user"],[class*="nickname"],[class*="nickName"],[class*="userName"],[class*="user-name"],.webcast-chatroom___user-name';
    const DY_BODIES =
      '[data-e2e="chat-message-text"],[data-e2e="chatroom-message-text"],[class*="comment-content"],[class*="message-content"]';
    const DY_GIFTS = '[data-e2e="gift-name"],[class*="gift-name"],[class*="giftName"]';
    const DY_COUNTS = '[data-e2e="gift-count"],[class*="gift-count"],[class*="giftCount"]';
    const DY_NOTICES =
      '[class*="bottom-message"],[class*="bottomMessage"],[class*="BottomMessage"],[class*="webcast-chatroom___bottom"],[class*="enter-effect"],[class*="member-message"],[class*="social-message"]';

    function parseGiftBody(raw) {
      const text = clean(raw).replace(/^[:：]\\s*/, '');
      const verb = text.match(/^(?:送出了|送出|赠送了|赠送|送给了主播|送给主播|打赏了)\\s*/);
      if (!verb) return null;
      let rest = text.slice(verb[0].length).replace(/[。！!~～]+$/, '').trim();
      let count = 1;
      const m = rest.match(/\\s*(?:[×xX*]\\s*(\\d+)|(\\d+)\\s*[个份朵辆发架次张只颗束])(?:\\s*[个份朵辆发架次张只颗束])?$/);
      if (m) {
        count = Number(m[1] || m[2]) || 1;
        rest = rest.slice(0, m.index).trim();
      }
      const gift = clean(rest) || '礼物';
      if (gift.length > 40) return null;
      return { gift, count: Math.min(9999, Math.max(1, count)) };
    }

    function parseDouyinLine(value) {
      const line = clean(value);
      if (!line || line.length > 500) return null;
      const giftMatch = line.match(/^([^:：]{1,40}?)\\s*[:：]?\\s*((?:送出了|送出|赠送了|赠送|送给了主播|送给主播|打赏了)\\s*.*)$/);
      if (giftMatch) {
        const parsed = parseGiftBody(giftMatch[2]);
        if (parsed) return { user: clean(giftMatch[1]), gift: parsed.gift, count: parsed.count, body: '' };
      }
      const orderMatch = line.match(/^([^:：]{1,40}?)\\s*[:：]?\\s*((?:正在去购买|刚刚下单|已下单|下单了|拍下了|购买了|抢购了|加入了购物车|正在购买|已拍下).*)$/);
      if (orderMatch) {
        return { user: clean(orderMatch[1]), gift: '', count: 1, body: '[下单购物] ' + clean(orderMatch[2]), isOrder: true };
      }
      const notice = line.match(/^(.{1,40}?)\\s*(来了|(?:进入|加入|来到)(?:了)?直播间|关注了(?:主播)?|(?:为主播)?点(?:了)?赞(?:了)?|(?:分享|转发)(?:了)?直播间)$/);
      if (notice && !/[:：]/.test(notice[1])) {
        return { user: clean(notice[1]), gift: '', count: 1, body: clean(notice[2]), isNotice: true };
      }
      const comment = line.match(/^([^:：]{1,40})[:：]\\s*(.+)$/);
      if (comment && !/^(https?|系统提示|公告|温馨提示)$/i.test(clean(comment[1]))) {
        return { user: clean(comment[1]), gift: '', count: 1, body: clean(comment[2]) };
      }
      return null;
    }

    function parseDouyinRow(row) {
      if (row.querySelectorAll(DY_ROWS).length > 1 || row.querySelectorAll(DY_NAMES).length > 1) return null;
      const nameNode = row.querySelector(DY_NAMES);
      const user = content(nameNode).replace(/[:：]\\s*$/, '');
      const giftNode = row.querySelector(DY_GIFTS);
      const gift = clean(content(giftNode) || giftNode?.getAttribute('alt'));
      const rawCount = content(row.querySelector(DY_COUNTS));
      const bodyNode = row.querySelector(DY_BODIES);
      if (user && gift) {
        return { user, gift, count: Number(rawCount.replace(/[^0-9]/g, '')) || 1, body: '' };
      }
      if (user && bodyNode && contentWithAlt(bodyNode)) {
        const bodyText = contentWithAlt(bodyNode);
        const giftFromBody = parseGiftBody(bodyText);
        if (giftFromBody) return { user, gift: giftFromBody.gift, count: giftFromBody.count, body: '' };
        return { user, gift: '', count: 1, body: bodyText };
      }
      const line = parseDouyinLine(contentWithAlt(row));
      if (line) return user ? { ...line, user } : line;
      return null;
    }

    function detectDouyinRoot() {
      for (const selector of DY_ROOTS) {
        const all = [...document.querySelectorAll(selector)];
        const vis = all.filter(visible);
        const target = vis.length === 1 ? vis[0] : all.length === 1 ? all[0] : null;
        if (target) {
          return { root: target, rowSelector: target.querySelector(DY_ROWS) ? DY_ROWS : ':scope > *' };
        }
      }
      const allRows = [...document.querySelectorAll(DY_ROWS)];
      const visRows = allRows.filter(visible);
      const rows = visRows.length >= 2 ? visRows : allRows;
      if (rows.length >= 2 && rows[0].parentElement) {
        return { root: rows[0].parentElement, rowSelector: DY_ROWS };
      }
      // Structural fallback inside right-side panel
      const width = document.documentElement.clientWidth || window.innerWidth;
      if (!width) return null;
      const parents = new Set();
      for (const el of [...document.querySelectorAll('div,li,[role="listitem"]')].slice(0, 4000)) {
        if (!visible(el) || !parseDouyinRow(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.left < width * 0.5 || rect.width > width * 0.5 || rect.width < 60) continue;
        if (el.parentElement) parents.add(el.parentElement);
      }
      let best = null;
      for (const parent of parents) {
        if (parent.querySelector('textarea,input,[contenteditable="true"]')) continue;
        const children = [...parent.children].filter(visible);
        const matched = children.filter((c) => parseDouyinRow(c));
        if (matched.length >= 2 && matched.length >= children.length * 0.5) {
          if (!best || matched.length > best.count) {
            best = { root: parent, rowSelector: ':scope > *', count: matched.length };
          }
        }
      }
      return best;
    }

    function scanDouyin() {
      const detected = detectDouyinRoot();
      if (detected) {
        const items = [...detected.root.querySelectorAll(detected.rowSelector)].slice(-60);
        for (const row of items) {
          const parsed = parseDouyinRow(row);
          if (!parsed) continue;
          const sig = 'dy|' + parsed.user + '|' + (parsed.gift || parsed.body) + '|' + parsed.count;
          if (!markSeen(sig)) continue;
          if (parsed.gift) {
            emit('gift', parsed.user, '送出了 ' + parsed.gift + ' x' + parsed.count, {
              giftName: parsed.gift,
              giftCount: parsed.count,
            });
          } else if (parsed.isOrder) {
            emit('superchat', parsed.user, parsed.body);
          } else if (parsed.isNotice) {
            const kind = /关注/.test(parsed.body) ? 'follow' : /赞/.test(parsed.body) ? 'like' : 'enter';
            emit(kind, parsed.user, parsed.body);
          } else if (parsed.body) {
            emit('comment', parsed.user, parsed.body);
          }
        }
      }

      // Bottom notice bar + floating gift/shopping toasts
      const notices = [...document.querySelectorAll(DY_NOTICES + ',[class*="ecom"],[class*="buy-notice"],[class*="order-notice"],[class*="gift-tray"],[class*="giftBanner"]')].filter(
        (el) => visible(el) && content(el).length > 0 && content(el).length <= 100
      );
      for (const el of notices) {
        const raw = content(el);
        const parsed = parseDouyinLine(raw);
        if (!parsed) continue;
        if (!parsed.isNotice && !parsed.isOrder && !parsed.gift) continue;
        const key = parsed.user + '|' + (parsed.gift || parsed.body);
        const now = Date.now();
        if (now - (recentNotice.get(key) || 0) < 8000) continue;
        recentNotice.set(key, now);
        if (parsed.gift) {
          emit('gift', parsed.user, '送出了 ' + parsed.gift + ' x' + parsed.count, {
            giftName: parsed.gift,
            giftCount: parsed.count,
          });
        } else if (parsed.isOrder) {
          emit('superchat', parsed.user, parsed.body);
        } else if (parsed.isNotice) {
          const kind = /关注/.test(parsed.body) ? 'follow' : /赞/.test(parsed.body) ? 'like' : 'enter';
          emit(kind, parsed.user, parsed.body);
        }
      }
    }

    function scanGeneric() {
      const sel = RULE.selectors || {};
      const root = (sel.roots || []).map((s) => document.querySelector(s)).find(Boolean) || document.body;
      const rowSelector = sel.rows || sel.row || '';
      let rows = rowSelector ? [...root.querySelectorAll(rowSelector)].slice(-60) : [];
      // 兜底：若目标平台改版导致类名失效，尝试在 root 内按列表项提取“昵称：内容”行
      if (rows.length === 0 && root !== document.body) {
        rows = [...root.querySelectorAll('div,li,[role="listitem"]')].slice(-60);
      }
      for (const row of rows) {
        const fullText = contentWithAlt(row);
        if (!fullText || fullText.length < 2 || fullText.length > 420) continue;
        const userEl = sel.user ? row.querySelector(sel.user) : null;
        const bodySelector = sel.body || sel.text || '';
        const textEl = bodySelector ? row.querySelector(bodySelector) : null;
        const giftEl = sel.gift ? row.querySelector(sel.gift) : null;
        let user = clean(userEl?.textContent).replace(/[:：]\\s*$/, '');
        let text = clean(textEl ? contentWithAlt(textEl) : '');
        if (!user || !text) {
          const parsedLine = parseDouyinLine(fullText);
          if (parsedLine) {
            if (!user) user = parsedLine.user;
            if (!text) text = parsedLine.gift ? ('送出了 ' + parsedLine.gift + ' x' + parsedLine.count) : parsedLine.body;
          }
        }
        user = user || '观众';
        text = text || fullText;
        const sig = 'gen|' + RULE.platform + '|' + user + '|' + text.slice(0, 120);
        if (!markSeen(sig)) continue;
        const giftFromText = parseGiftBody(text);
        const isGift = Boolean(giftEl) || Boolean(giftFromText) || /送出了|送出|打赏了|sent\\s+a|gifted|super\\s*chat/i.test(fullText);
        if (isGift) {
          const giftName = clean(giftEl?.textContent) || giftFromText?.gift || '礼物';
          const giftCount = giftFromText?.count || 1;
          emit('gift', user, text, { giftName, giftCount });
        } else if (/^(来了|进入(?:了)?直播间|加入(?:了)?直播间|joined)$/i.test(text)) {
          emit('enter', user, text);
        } else if (/^(关注了(?:主播)?|followed)$/i.test(text)) {
          emit('follow', user, text);
        } else {
          emit('comment', user, text);
        }
      }
    }

    const scan = RULE.platform === 'douyin' ? scanDouyin : scanGeneric;
    let scanTimer = null;
    const scheduleScan = () => {
      if (scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        try {
          scan();
          if (recentNotice.size > 300) {
            const cutoff = Date.now() - 15000;
            for (const [k, ts] of recentNotice.entries()) {
              if (ts < cutoff) recentNotice.delete(k);
            }
          }
        } catch {}
      }, 350);
    };

    const observer = new MutationObserver(scheduleScan);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(scheduleScan, 1800);
    scheduleScan();
  })();`;
}