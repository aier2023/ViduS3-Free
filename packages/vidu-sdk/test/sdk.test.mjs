import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ViduHttpClient,
  ViduControlSocket,
  estimateSessionCost,
  canStartSession,
  getProviderCapabilities,
} from '../dist/index.js';

test('estimateSessionCost syncs official 1 credit/sec ceil pricing', () => {
  const cost = estimateSessionCost(100.2);
  assert.equal(cost.billedSeconds, 101);
  assert.equal(cost.credits, 101);
  assert.equal(cost.rmb, Number((101 * 0.03125).toFixed(4)));
  assert.equal(canStartSession(44), false);
  assert.equal(canStartSession(45), true);
});

test('getProviderCapabilities reflects qwen_omni vs doubao regional constraints', () => {
  const qwenCn = getProviderCapabilities('cn', 'qwen_omni');
  assert.equal(qwenCn.supportsTextMsg, true);
  assert.equal(qwenCn.supportsTextTts, false);

  const doubaoCn = getProviderCapabilities('cn', 'doubao');
  assert.equal(doubaoCn.supportsTextTts, true);
  assert.equal(doubaoCn.supportsTextMsg, false);
  assert.equal(doubaoCn.supportsSessionUpdate, true);
  assert.equal(doubaoCn.supportsVoiceClone, true);

  const doubaoGlobal = getProviderCapabilities('global', 'doubao');
  assert.equal(doubaoGlobal.supportsTextMsg, true);
  assert.equal(doubaoGlobal.supportsSessionUpdate, false);
  assert.equal(doubaoGlobal.supportsVoiceClone, false);
});

test('ViduHttpClient uses Token prefix for Avatar and raw key for Editing', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return new Response(
      JSON.stringify({
        live: { id: '9007199254740999', status: 'waiting', model: 'vidu-s3' },
        client_secret: 'sec_123',
        rtc: { provider: 'artc' },
      }),
      { status: 200 }
    );
  };

  const client = new ViduHttpClient({ region: 'cn', apiKey: 'vda_test_key', fetchImpl: fakeFetch });
  await client.createAvatarSession({ avatar: { persona: '主播人设', id: 'av-1' } });
  await client.createEditingSession({ model: 'vidu-s3', prompt: '雪山背景' });

  assert.equal(calls[0].headers.Authorization, 'Token vda_test_key');
  assert.equal(calls[1].headers.Authorization, 'vda_test_key');
  assert.equal(calls[0].url, 'https://api.vidu.cn/live/s_avatar/realtime');
  assert.equal(calls[1].url, 'https://api.vidu.cn/live/v1/streams');
});

test('ViduControlSocket handles NOT_READY retry and switch_avatar progress frames', async () => {
  class FakeWS {
    constructor() {
      this.readyState = 1;
      this.sent = [];
      this.listeners = new Map();
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) ?? [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    emit(type, ev) {
      for (const fn of this.listeners.get(type) ?? []) fn(ev);
    }
    send(data) {
      this.sent.push(JSON.parse(data));
    }
    close() {
      this.readyState = 3;
      this.emit('close', { code: 1000 });
    }
  }

  let fakeWs;
  const states = [];
  const sock = new ViduControlSocket({
    region: 'cn',
    liveId: '123456',
    clientSecret: 'sec',
    notReadyRetryMs: 20,
    wsFactory: () => {
      fakeWs = new FakeWS();
      return fakeWs;
    },
    onStateChange: (s) => states.push(s),
  });

  sock.connect();
  fakeWs.emit('open', {});
  assert.equal(fakeWs.sent[0].type, 1);

  // First ack is NOT_READY
  fakeWs.emit('message', {
    data: JSON.stringify({
      type: 2,
      live_id: '123456',
      conn_id: '1',
      seq_id: 2,
      payload: { conn_init_ack: { success: false, error_code: 'NOT_READY' } },
    }),
  });

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(fakeWs.sent.length, 2);

  // Second ack succeeds
  fakeWs.emit('message', {
    data: JSON.stringify({
      type: 2,
      live_id: '123456',
      conn_id: '1',
      seq_id: 3,
      payload: { conn_init_ack: { success: true } },
    }),
  });
  assert.equal(sock.getState(), 'ready');

  // switch_avatar ignores preparing/running and resolves on finished
  const switchPromise = sock.switchAvatar({
    switch_videos: ['https://example.com/t.mp4'],
    avatar_id: 'av-2',
  });
  const switchFrame = fakeWs.sent[fakeWs.sent.length - 1];
  assert.equal(switchFrame.type, 16);

  fakeWs.emit('message', {
    data: JSON.stringify({
      type: 104,
      live_id: '123456',
      conn_id: '1',
      seq_id: switchFrame.seq_id,
      payload: { msg: { source: 'switch_avatar', status: 'preparing' } },
    }),
  });
  fakeWs.emit('message', {
    data: JSON.stringify({
      type: 104,
      live_id: '123456',
      conn_id: '1',
      seq_id: switchFrame.seq_id,
      payload: { msg: { source: 'switch_avatar', status: 'finished', success: true } },
    }),
  });

  const res = await switchPromise;
  assert.equal(res.success, true);
  assert.equal(res.status, 'finished');
  sock.hangup();
});

test('ViduHttpClient covers action libraries, knowledge bases, and memories endpoints', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    return new Response(JSON.stringify({ id: 'res-1', items: [], results: [], total: 0 }), {
      status: 200,
    });
  };

  const client = new ViduHttpClient({ region: 'cn', apiKey: 'vda_test_key', fetchImpl: fakeFetch });
  await client.createActionLibrary('手势库', '常用动作');
  await client.createAction('lib-1', {
    name: '挥手',
    action_type: 'composite_poses',
    trigger: '观众打招呼',
    description: '双手向镜头挥手打招呼',
  });
  await client.createKnowledgeBase('产品FAQ');
  await client.addKnowledgeDocument('kb-1', 'https://example.com/faq.md', 'faq.md');
  await client.searchMemories({ user_id: 'u-1', query: '喜欢什么', limit: 5 });

  assert.equal(calls[0].url, 'https://api.vidu.cn/live/v1/action-libraries');
  assert.equal(calls[1].url, 'https://api.vidu.cn/live/v1/action-libraries/lib-1/actions');
  assert.equal(calls[2].url, 'https://api.vidu.cn/live/v1/knowledge-bases');
  assert.equal(calls[3].url, 'https://api.vidu.cn/live/v1/knowledge-bases/kb-1/documents');
  assert.equal(calls[4].url, 'https://api.vidu.cn/live/v1/memories/search');
});