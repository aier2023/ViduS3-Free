import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  estimateSessionCost,
  type ActionLibrary,
  type AvatarAsset,
  type KnowledgeBase,
  type PromptOperationImage,
} from '@vidus3/vidu-sdk';
import { DEFAULT_PLATFORM_RULES, type NormalizedEvent } from '@vidus3/interaction-engine';
import { SidebarNav } from './components/SidebarNav';
import { TitleBar } from './components/TitleBar';
import { ChannelRuntime, type ChannelRuntimeSnapshot } from './services/channelRuntime';
import {
  createChannelHttpClient,
  getDesktopBridge,
  type ObsStatusSnapshot,
  type RtmpPushStatus,
  type VirtualCamStatus,
} from './services/desktopApi';
import {
  DEFAULT_AUDIO_ROUTING,
  DEFAULT_CHANNELS,
  DEFAULT_DANMAKU_MODERATION,
  DEFAULT_LINKAGE_RULES,
  type CharacterProfile,
  type DanmakuFeedItem,
  type LiveChannel,
  type LiveLinkageRule,
  type ObsSavedConfig,
  type ToastMessage,
  type WorkspaceId,
} from './types/studio';
import { AboutView } from './views/AboutView';
import { AssetsCenterView } from './views/AssetsCenterView';
import { AvatarStudioView } from './views/AvatarStudioView';
import { OFFICIAL_BUILTIN_PROFILES, resolveValidVoice } from './data/officialCatalog';
import { HistoryBillingView } from './views/HistoryBillingView';
import { OutputCenterView } from './views/OutputCenterView';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceId>('avatar');
  const [channels, setChannels] = useState<LiveChannel[]>(DEFAULT_CHANNELS);
  const [activeId, setActiveId] = useState<string>('ch-1');
  const [profiles, setProfiles] = useState<CharacterProfile[]>(OFFICIAL_BUILTIN_PROFILES);
  const [vcamStatus, setVcamStatus] = useState<VirtualCamStatus | null>(null);
  const [obsConfig, setObsConfig] = useState<ObsSavedConfig>({
    url: 'ws://127.0.0.1:4455',
    password: '',
    ffmpegPath: 'ffmpeg',
  });
  const [obsStatus, setObsStatus] = useState<ObsStatusSnapshot>({
    connected: false,
    streaming: false,
    recording: false,
    virtualCamActive: false,
    scenes: [],
  });
  const [rtmpStatuses, setRtmpStatuses] = useState<Record<string, RtmpPushStatus>>({});
  const [runtimeSnaps, setRuntimeSnaps] = useState<Record<string, ChannelRuntimeSnapshot>>({});
  const [feeds, setFeeds] = useState<Record<string, DanmakuFeedItem[]>>({});
  const [assets, setAssets] = useState<AvatarAsset[]>([]);
  const [voices, setVoices] = useState<string[]>(['vidu-xiaoya']);
  const [actionLibraries, setActionLibraries] = useState<ActionLibrary[]>([]);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [metrics, setMetrics] = useState({
    cpuCores: 8,
    totalMemoryGb: 16,
    freeMemoryGb: 8,
    recommendedMaxChannels: 1,
  });

  const runtimesRef = useRef<Map<string, ChannelRuntime>>(new Map());
  const stageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const channelsRef = useRef<LiveChannel[]>(channels);
  channelsRef.current = channels;
  const sessionArchivesRef = useRef<Record<string, NormalizedEvent[]>>({});
  const [archiveTicks, setArchiveTicks] = useState<Record<string, number>>({});
  const lastPersistedConfigRef = useRef<string>('');
  const lastSavedSecretsRef = useRef<Record<string, string>>({});

  const notify = (type: ToastMessage['type'], text: string) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  };

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeId) ?? channels[0],
    [channels, activeId]
  );

  const syncChannelModerationToRuntime = (ch: LiveChannel, rt?: ChannelRuntime) => {
    const target = rt ?? runtimesRef.current.get(ch.id);
    if (!target) return;
    const mod = { ...DEFAULT_DANMAKU_MODERATION, ...(ch.danmakuModeration ?? {}) };
    target.updateInteractionConfig({
      autoInteractEnabled: mod.autoInteractEnabled,
      presetBlockWordsEnabled: mod.presetBlockWordsEnabled,
      customBlockWords: mod.customBlockWords,
      blockedUsers: mod.blockedUsers,
      briefReply: mod.briefReply ?? true,
      giftOnlyAction: mod.giftOnlyAction ?? true,
      mergeSameUserComments: mod.mergeSameUserComments ?? true,
      broadcastEnabled: mod.broadcastEnabled ?? false,
      broadcastIntervalMinutes: mod.broadcastIntervalMinutes ?? 5,
      broadcastMessages: mod.broadcastMessages ?? DEFAULT_DANMAKU_MODERATION.broadcastMessages,
      minGapMs: mod.minGapMs ?? 2500,
      filters: mod.filters ?? DEFAULT_DANMAKU_MODERATION.filters,
      idleEnabled: mod.idleEnabled ?? true,
      idleSeconds: mod.idleSeconds ?? 25,
      idleTopics: mod.idleTopics ?? DEFAULT_DANMAKU_MODERATION.idleTopics,
    });
  };

  const getOrCreateRuntime = (channelId: string): ChannelRuntime => {
    let rt = runtimesRef.current.get(channelId);
    if (!rt) {
      rt = new ChannelRuntime(channelId, (snap) => {
        setRuntimeSnaps((prev) => ({ ...prev, [channelId]: snap }));
      });
      runtimesRef.current.set(channelId, rt);
    }
    const ch = channelsRef.current.find((c) => c.id === channelId);
    if (ch) syncChannelModerationToRuntime(ch, rt);
    return rt;
  };

  const triggerLinkageRule = (ch: LiveChannel, rule: LiveLinkageRule, sourceLabel: string) => {
    const rt = getOrCreateRuntime(ch.id);
    if (ch.status !== 'live') {
      notify(
        'info',
        `[联动预演] 命中「${rule.name}」（来源：${sourceLabel}）。开播后将自动播报并触发换装/特效 ${rule.durationSeconds} 秒！`
      );
      return;
    }

    if (rule.avatarScript.trim()) {
      rt.sendManualText(rule.avatarScript.trim(), 'auto');
    }
    if (rule.editingEnabled && rule.editingPrompt.trim()) {
      if (rule.editingRefImage.trim()) {
        const hintText = `${rule.name} ${rule.editingPrompt}`.toLowerCase();
        const inferredKind: 'garment' | 'background' | 'object' =
          /背景|场景|雪山|海边|霓虹|展厅|背景图|background|scene/.test(hintText)
            ? 'background'
            : /手持|举起|展示商品|道具|礼盒|杯子|口红|商品图|object|prop/.test(hintText)
              ? 'object'
              : 'garment';
        notify(
          'info',
          `正在向 Vidu S3 下发实时${inferredKind === 'background' ? '换背景' : inferredKind === 'object' ? '展示物品' : '换装'}指令「${rule.name}」（约需 3~6 秒渲染生效）...`
        );
        void rt
          .promptOperation([
            {
              image_id: `link_${Date.now()}`,
              image_uri: rule.editingRefImage.trim(),
              kind: inferredKind,
              user_text: rule.editingPrompt.trim(),
            },
          ])
          .then((res) => {
            if (res && res.success === false) {
              notify('error', `联动换装/换景失败：${res.message || res.code || '服务端返回失败'}`);
            } else {
              notify(
                'success',
                `联动${inferredKind === 'background' ? '换背景' : inferredKind === 'object' ? '展示商品' : '换装'}已生效：「${rule.name}」`
              );
            }
          })
          .catch((e) => {
            notify('error', `联动换装/换景失败：${e instanceof Error ? e.message : String(e)}`);
          });
        return;
      } else {
        void rt.triggerAction(`配合特效展示：${rule.editingPrompt.slice(0, 60)}`)?.catch(() => {});
        notify(
          'warn',
          `「${rule.name}」已触发口播与动作，但未配置服装/背景参考图。请在右侧「联动」标签上传或选择参考图。`
        );
        return;
      }
    }
    notify('success', `联动触发成功：「${rule.name}」（来源：${sourceLabel}）`);
  };

  const evaluateLinkageForEvent = (channelId: string, ev: NormalizedEvent) => {
    const ch = channelsRef.current.find((c) => c.id === channelId);
    if (!ch) return;
    const text = `${ev.gift || ''} ${ev.body || ''}`.toLowerCase();
    for (const rule of ch.linkageRules) {
      if (!rule.enabled) continue;
      if (rule.triggerType === 'gift' && ev.kind !== 'gift') continue;
      if (rule.triggerType === 'comment' && ev.kind !== 'comment') continue;
      const kws = rule.keywords
        .split(/[,，、\s]+/)
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (kws.some((kw) => text.includes(kw))) {
        triggerLinkageRule(ch, rule, `${ev.user} (${ev.kind === 'gift' ? '礼物' : '弹幕'})`);
        break;
      }
    }
  };

  const processIncomingDanmaku = (channelId: string, ev: NormalizedEvent, fromCollector: boolean) => {
    const rt = getOrCreateRuntime(channelId);
    const ch = channelsRef.current.find((c) => c.id === channelId);
    if (ch) syncChannelModerationToRuntime(ch, rt);

    const moderationResult = rt.ingestCollectorEvent(ev);
    const isHardBlocked =
      !moderationResult.accepted &&
      Boolean(
        moderationResult.reason?.startsWith('BLOCKED_USER:') ||
          moderationResult.reason?.startsWith('BLOCKED_WORD:')
      );
    if (isHardBlocked) {
      return moderationResult;
    }

    evaluateLinkageForEvent(channelId, ev);

    const archive = sessionArchivesRef.current[channelId] ?? [];
    archive.push(ev);
    if (archive.length > 5000) archive.shift();
    sessionArchivesRef.current[channelId] = archive;
    if (archive.length <= 20 || archive.length % 5 === 0) {
      setArchiveTicks((prev) => ({ ...prev, [channelId]: archive.length }));
    }

    const feedItem: DanmakuFeedItem = {
      ...ev,
      moderationResult,
    };
    setFeeds((prev) => {
      const current = prev[channelId] ?? [];
      const nextList = [feedItem, ...current];
      if (nextList.length > 80) nextList.length = 80;
      return {
        ...prev,
        [channelId]: nextList,
      };
    });
    if (fromCollector) {
      setChannels((prev) =>
        prev.map((c) => (c.id === channelId ? { ...c, collectorCount: c.collectorCount + 1 } : c))
      );
    }
    return moderationResult;
  };

  useEffect(() => {
    if (workspace !== 'avatar') return;
    const timer = setTimeout(() => {
      for (const [chId, rt] of runtimesRef.current.entries()) {
        const container = stageRefs.current[chId];
        if (container) {
          rt.attachVideoContainer(container);
        }
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [workspace, activeChannel.id]);

  // Boot: load system metrics, persisted local config, encrypted API key, virtual cam & OBS status
  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) {
      setHydrated(true);
      return;
    }

    void (async () => {
      try {
        const [sys, savedCfg, obsStat, vcamStat, defaultAvatarImg] = await Promise.all([
          bridge.getSystemMetrics(),
          bridge.readConfig(),
          bridge.obsGetStatus(),
          bridge.vcamGetStatus(),
          bridge.readDefaultAvatar().catch(() => ''),
        ]);
        setMetrics(sys);
        setObsStatus(obsStat);
        setVcamStatus(vcamStat);

        const builtinProfiles: CharacterProfile[] = OFFICIAL_BUILTIN_PROFILES.map((p, i) => ({
          ...p,
          avatarImageUri: i === 0 ? defaultAvatarImg || p.avatarImageUri : p.avatarImageUri || defaultAvatarImg,
        }));

        if (savedCfg && Array.isArray(savedCfg.channels) && savedCfg.channels.length > 0) {
          const raw = savedCfg.channels[0] as Partial<LiveChannel>;
          const base = DEFAULT_CHANNELS[0];
          const id = raw.id || 'ch-1';
          const savedKey = await bridge.readSecret(`apiKey:${id}`);
          const resolvedProvider = raw.voiceProvider ?? base.voiceProvider;
          const restored: LiveChannel = {
            ...base,
            ...raw,
            id,
            embeddedPreviewOpen: false,
            voice: resolveValidVoice(raw.voice ?? base.voice, resolvedProvider),
            activeProfileId: raw.activeProfileId ?? base.activeProfileId,
            activeProfileName: raw.activeProfileName ?? base.activeProfileName,
            avatarImageUri: raw.avatarImageUri || defaultAvatarImg,
            linkageRules: (() => {
              const savedRules = Array.isArray(raw.linkageRules) ? raw.linkageRules : [];
              if (savedRules.length === 0) return DEFAULT_LINKAGE_RULES.map((r) => ({ ...r }));
              return savedRules;
            })(),
            audioRouting: {
              ...DEFAULT_AUDIO_ROUTING,
              ...(raw.audioRouting ?? {}),
            },
            danmakuModeration: {
              ...DEFAULT_DANMAKU_MODERATION,
              ...(raw.danmakuModeration ?? {}),
              customBlockWords: Array.isArray(raw.danmakuModeration?.customBlockWords)
                ? raw.danmakuModeration.customBlockWords
                : [],
              blockedUsers: Array.isArray(raw.danmakuModeration?.blockedUsers)
                ? raw.danmakuModeration.blockedUsers
                : [],
            },
            apiKey: savedKey || '',
            status: 'idle',
            collectorOpen: false,
            elapsedSeconds: 0,
          };
          setChannels([restored]);
          setActiveId(restored.id);
        } else {
          setChannels((prev) =>
            prev.map((c, idx) =>
              idx === 0
                ? {
                    ...c,
                    avatarImageUri: c.avatarImageUri || defaultAvatarImg,
                  }
                : c
            )
          );
        }

        if (savedCfg && Array.isArray(savedCfg.profiles)) {
          const custom = (savedCfg.profiles as CharacterProfile[])
            .filter((p) => !p.builtIn)
            .map((p) => ({
              ...p,
              voice: resolveValidVoice(p.voice, p.voiceProvider ?? 'qwen_omni'),
            }));
          setProfiles([...builtinProfiles, ...custom]);
        } else {
          setProfiles(builtinProfiles);
        }

        if (savedCfg?.obsConfig && typeof savedCfg.obsConfig === 'object') {
          const obsPwd = await bridge.readSecret('obs:password');
          setObsConfig((prev) => ({
            ...prev,
            ...(savedCfg.obsConfig as Partial<ObsSavedConfig>),
            password: obsPwd || '',
          }));
        }
      } finally {
        setHydrated(true);
      }
    })();

    const offEvent = bridge.onCollectorEvent((raw) => {
      const channelId = String(raw.channelId ?? '');
      if (!channelId) return;
      const ev: NormalizedEvent = {
        id: String(raw.id ?? `ev_${Date.now()}`),
        channelId,
        platform: (raw.platform as NormalizedEvent['platform']) ?? 'douyin',
        kind: (raw.kind as NormalizedEvent['kind']) ?? 'comment',
        user: String(raw.user ?? '观众'),
        body: String(raw.body ?? raw.text ?? ''),
        gift: raw.giftName ? String(raw.giftName) : undefined,
        count: typeof raw.giftCount === 'number' ? raw.giftCount : undefined,
        timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : Date.now(),
      };
      processIncomingDanmaku(channelId, ev, true);
    });

    const offRoom = bridge.onCollectorRoomDetected((info) => {
      setChannels((prev) =>
        prev.map((c) =>
          c.id === info.channelId && c.roomInput !== info.roomId ? { ...c, roomInput: info.roomId } : c
        )
      );
      notify('info', `已自动识别并回填直播间房间号：${info.roomId}`);
    });

    const offClosed = bridge.onCollectorClosed((info) => {
      setChannels((prev) =>
        prev.map((c) => (c.id === info.channelId ? { ...c, collectorOpen: false } : c))
      );
    });

    const offRtmp = bridge.onRtmpStatus((st) => {
      setRtmpStatuses((prev) => ({ ...prev, [st.channelId]: st }));
    });

    return () => {
      offEvent();
      offRoom();
      offClosed();
      offRtmp();
    };
  }, []);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge || !vcamStatus?.active) return;
    const timer = setInterval(() => {
      void bridge.vcamGetStatus().then(setVcamStatus).catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [vcamStatus?.active]);

  // Auto-persist local config + encrypted API keys
  useEffect(() => {
    if (!hydrated) return;
    const bridge = getDesktopBridge();
    if (!bridge) return;
    const timer = setTimeout(() => {
      const sanitizedChannels = channels.map((c) => ({
        ...c,
        apiKey: '',
        status: 'idle' as const,
        elapsedSeconds: 0,
        collectorOpen: false,
        collectorPreviewVisible: false,
        collectorCount: 0,
      }));
      const payload = {
        channels: sanitizedChannels,
        profiles: profiles.filter((p) => !p.builtIn),
        obsConfig: { ...obsConfig, password: '' },
      };
      const serialized = JSON.stringify(payload);
      if (serialized !== lastPersistedConfigRef.current) {
        lastPersistedConfigRef.current = serialized;
        void bridge.writeConfig(payload);
      }
      const nextSecrets: Record<string, string> = {
        'obs:password': obsConfig.password ?? '',
      };
      for (const c of channels) {
        nextSecrets[`apiKey:${c.id}`] = c.apiKey ?? '';
      }
      for (const [k, v] of Object.entries(nextSecrets)) {
        if (lastSavedSecretsRef.current[k] !== v) {
          lastSavedSecretsRef.current[k] = v;
          void bridge.saveSecret(k, v);
        }
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [channels, profiles, obsConfig, hydrated]);

  useEffect(() => {
    const timer = setInterval(() => {
      setChannels((prev) => {
        if (!prev.some((c) => c.status === 'live')) return prev;
        return prev.map((c) => (c.status === 'live' ? { ...c, elapsedSeconds: c.elapsedSeconds + 1 } : c));
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const updateChannel = (id: string, patch: Partial<LiveChannel>) => {
    const safePatch: Partial<LiveChannel> = { ...patch };
    if (safePatch.platform && !safePatch.region) {
      const rule = DEFAULT_PLATFORM_RULES[safePatch.platform];
      if (rule) {
        safePatch.region = rule.region;
        if (rule.region === 'global') {
          notify('info', `已自动切换为海外节点 (api.vidu.com)，适配 ${rule.name} 海外接口`);
        }
      }
    }
    setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, ...safePatch } : c)));
    if (safePatch.danmakuModeration) {
      const words = (safePatch.danmakuModeration.customBlockWords ?? [])
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean);
      const users = (safePatch.danmakuModeration.blockedUsers ?? [])
        .map((u) => u.trim().toLowerCase())
        .filter(Boolean);
      if (words.length > 0 || users.length > 0) {
        setFeeds((prev) => {
          const cur = prev[id];
          if (!cur?.length) return prev;
          const filtered = cur.filter((item) => {
            const bodyLow = (item.body || '').toLowerCase();
            const userLow = (item.user || '').toLowerCase();
            if (users.includes(userLow)) return false;
            if (item.kind !== 'gift' && words.some((w) => bodyLow.includes(w) || userLow.includes(w))) {
              return false;
            }
            return true;
          });
          return filtered.length === cur.length ? prev : { ...prev, [id]: filtered };
        });
      }
    }
  };

  const handleSaveProfile = (profile: CharacterProfile): { ok: boolean; reason?: string } => {
    setProfiles((prev) => {
      if (prev.some((p) => p.id === profile.id)) {
        return prev.map((p) => (p.id === profile.id ? profile : p));
      }
      return [...prev, profile];
    });
    return { ok: true };
  };

  const handleDeleteProfile = (id: string) => {
    setProfiles((prev) => prev.filter((p) => p.builtIn || p.id !== id));
    notify('info', '已删除自定义角色方案');
  };

  const handleApplyProfileToChannel = (p: CharacterProfile) => {
    updateChannel(activeChannel.id, {
      activeProfileId: p.id,
      activeProfileName: p.name,
      avatarId: p.avatarId,
      avatarImageUri: p.avatarImageUri || activeChannel.avatarImageUri,
      voice: resolveValidVoice(p.voice, p.voiceProvider),
      voiceProvider: p.voiceProvider,
      persona: p.persona,
      actionLibraryId: p.actionLibraryId,
      knowledgeBaseId: p.knowledgeBaseId,
      localKnowledgeText: p.knowledgeFaq?.length ? p.knowledgeFaq.join('\n\n') : activeChannel.localKnowledgeText,
    });
    notify('success', `已为「${activeChannel.name}」套用角色：${p.name}`);
  };

  const handleToggleVcam = async (ch: LiveChannel) => {
    const bridge = getDesktopBridge();
    if (!bridge) {
      notify('warn', '内置虚拟摄像头仅在桌面端运行');
      return;
    }
    if (vcamStatus?.active && vcamStatus.channelId === ch.id) {
      const next = await bridge.vcamStop();
      setVcamStatus(next);
      notify('info', '已停止内置虚拟摄像头输出');
      return;
    }
    const next = await bridge.vcamStart({
      channelId: ch.id,
      width: ch.aspect === 'portrait' ? 720 : 1280,
      height: ch.aspect === 'portrait' ? 1280 : 720,
      fps: 30,
    });
    setVcamStatus(next);
    notify(
      'success',
      `已开启内置虚拟摄像头「${next.deviceName}」(${ch.name})，可直接在抖音直播伴侣 / TikTok Live Studio 选择使用`
    );
  };

  const handleSyncAssets = async (ch: LiveChannel) => {
    if (!ch.apiKey.trim()) {
      notify('warn', '请先在导播台「密钥/设定」填写您的 Vidu S3 API Key 再同步资产');
      return;
    }
    try {
      const http = createChannelHttpClient({
        region: ch.region,
        apiKey: ch.apiKey.trim(),
      });
      const [avRes, vRes, actRes, kbRes] = await Promise.all([
        http.listAvatarAssets(0, 50).catch(() => ({ items: [], avatars: [] })),
        http.listVoices().catch(() => ({ voices: [], public_voices: [] })),
        http.listActionLibraries(0, 50).catch(() => ({ items: [] })),
        http.listKnowledgeBases(0, 50).catch(() => ({ items: [] })),
      ]);

      const avList = avRes.items ?? avRes.avatars ?? [];
      setAssets(avList);
      if (avList[0] && !ch.avatarId) {
        updateChannel(ch.id, { avatarId: avList[0].id });
      }
      const allVoices = [
        ...(vRes.voices ?? []).map((v) => v.voice),
        ...(vRes.public_voices ?? []).map((v) => v.voice),
      ];
      if (allVoices.length > 0) setVoices(Array.from(new Set(allVoices)));
      setActionLibraries(actRes.items ?? []);
      setKnowledgeBases(kbRes.items ?? []);

      notify(
        'success',
        `同步成功：${avList.length} 个形象 · ${allVoices.length} 个音色 · ${actRes.items?.length ?? 0} 个动作库 · ${kbRes.items?.length ?? 0} 个知识库`
      );
    } catch (err) {
      notify('error', `资产同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleToggleLive = async (ch: LiveChannel) => {
    const rt = getOrCreateRuntime(ch.id);
    if (ch.status === 'live') {
      updateChannel(ch.id, { status: 'idle' });
      const finalInfo = await rt.stop();
      if (finalInfo?.billed_seconds) {
        notify(
          'info',
          `已停播，官方精准结算：${finalInfo.billed_seconds} 秒 / ${finalInfo.credits_cost ?? finalInfo.billed_seconds} 积分`
        );
      } else {
        notify('info', `${ch.name} 已停止直播`);
      }
      return;
    }

    if (!ch.apiKey.trim()) {
      notify('warn', '请先在右侧「密钥/设定」面板填入您的 Vidu S3 API Key');
      return;
    }

    updateChannel(ch.id, {
      status: 'starting',
      elapsedSeconds: 0,
    });
    try {
      const mergedPersona = ch.localKnowledgeText?.trim()
        ? `${ch.persona}\n\n【商品与直播间补充知识库（请优先依据以下内容回答观众提问）】\n${ch.localKnowledgeText.trim().slice(0, 4000)}`
        : ch.persona;
      await rt.start({
        channelId: ch.id,
        productMode: 'avatar',
        region: ch.region,
        apiKey: ch.apiKey.trim(),
        voiceProvider: ch.voiceProvider,
        resolution: ch.resolution,
        moderation: ch.moderation,
        avatarId: ch.avatarId || undefined,
        avatarImageUri: ch.avatarImageUri || undefined,
        voice: ch.voice || undefined,
        persona: mergedPersona,
        enableIdleMotion: ch.enableIdleMotion,
        actionLibraryId: ch.actionLibraryId || undefined,
        knowledgeBaseId: ch.knowledgeBaseId || undefined,
        memoryUserId: ch.memoryUserId || undefined,
        enableRecording: ch.enableRecording,
        editingPrompt: '',
        videoContainer: stageRefs.current[ch.id] ?? null,
      });
      updateChannel(ch.id, { status: 'live' });
      const bridge = getDesktopBridge();
      if (bridge && !vcamStatus?.active) {
        const vcamNext = await bridge
          .vcamStart({
            channelId: ch.id,
            width: ch.aspect === 'portrait' ? 720 : 1280,
            height: ch.aspect === 'portrait' ? 1280 : 720,
            fps: 30,
          })
          .catch(() => null);
        if (vcamNext) setVcamStatus(vcamNext);
      }
      notify(
        'success',
        `${ch.name} (S3 Avatar) 已成功开播并开启虚拟摄像头输出！请在直播伴侣开播后回填直播间链接接入互动`
      );
    } catch (err) {
      updateChannel(ch.id, { status: 'idle' });
      notify('error', `开播失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenCollector = async (ch: LiveChannel) => {
    const bridge = getDesktopBridge();
    if (!bridge) {
      notify('warn', '后台静默采集仅在桌面端可用');
      return;
    }
    const res = await bridge.openCollectorWindow({
      channelId: ch.id,
      platform: ch.platform,
      roomInput: ch.roomInput,
      silent: true,
    });
    if (res.opened) {
      updateChannel(ch.id, { collectorOpen: true, embeddedPreviewOpen: false });
      notify(
        'success',
        '直播间连接成功！正在后台零视频静默采集评论与礼物（如需看画面或扫码登录，点击「显示直播画面」）'
      );
    }
  };

  const handleToggleCollectorPreview = async (ch: LiveChannel) => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    const nextVisible = !ch.embeddedPreviewOpen;
    const res = await bridge.setCollectorPreviewVisible(ch.id, nextVisible);
    if (res.ok) {
      updateChannel(ch.id, { embeddedPreviewOpen: nextVisible });
      notify(
        'info',
        nextVisible
          ? '已显示直播间画面（支持查看源画面或扫码登录）'
          : '已隐藏直播间画面，已切回零视频极速静默采集模式'
      );
    }
  };

  const handleCloseCollector = async (ch: LiveChannel) => {
    await getDesktopBridge()?.closeCollectorWindow(ch.id);
    updateChannel(ch.id, { collectorOpen: false, embeddedPreviewOpen: false });
    notify('info', '已断开直播间采集连接');
  };

  const handleOpenPlatformLogin = async (ch: LiveChannel) => {
    const bridge = getDesktopBridge();
    if (!bridge) {
      notify('warn', '平台账号登录窗口仅在桌面端可用');
      return;
    }
    const res = await bridge.openCollectorWindow({
      channelId: ch.id,
      platform: ch.platform,
      roomInput: ch.roomInput,
      silent: false,
    });
    if (res.opened) {
      updateChannel(ch.id, { collectorOpen: true, embeddedPreviewOpen: true });
      notify(
        'success',
        '已打开直播平台登录窗口（扫码登录后可获取完整弹幕、送礼与下单信息；登录完成后点「隐藏直播画面」即可回到极速省资源采集）'
      );
    }
  };

  const getSessionArchiveStats = (channelId: string) => {
    void archiveTicks[channelId];
    const list = sessionArchivesRef.current[channelId] ?? [];
    let comments = 0;
    let gifts = 0;
    let orders = 0;
    let joins = 0;
    const minuteBuckets = new Map<string, number>();
    for (const ev of list) {
      if (ev.kind === 'gift') gifts += 1;
      else if (ev.kind === 'superchat' || (ev.body || '').includes('[下单购物]')) orders += 1;
      else if (ev.kind === 'enter') joins += 1;
      else comments += 1;
      const d = new Date(ev.timestamp || Date.now());
      const bucket = `${String(d.getHours()).padStart(2, '0')}:${String(Math.floor(d.getMinutes() / 5) * 5).padStart(2, '0')}`;
      minuteBuckets.set(
        bucket,
        (minuteBuckets.get(bucket) ?? 0) + (ev.kind === 'gift' || ev.kind === 'superchat' ? 3 : 1)
      );
    }
    let peakWindow = '数据采集中';
    let maxScore = 0;
    for (const [k, v] of minuteBuckets.entries()) {
      if (v > maxScore) {
        maxScore = v;
        peakWindow = `${k} 前后`;
      }
    }
    return { total: list.length, comments, gifts, orders, joins, peakWindow };
  };

  const handleGenerateLiveReview = async (ch: LiveChannel): Promise<{ report: string } | null> => {
    const list = sessionArchivesRef.current[ch.id] ?? [];
    if (list.length === 0) {
      notify('warn', '当前尚无缓存的本场弹幕/送礼数据，请先连接直播间采集或发送几条测试弹幕');
      return null;
    }
    const stats = getSessionArchiveStats(ch.id);
    const report = [
      `# ${ch.name} 本地直播统计复盘（${new Date().toLocaleString()}）`,
      `- 缓存事件总计：${stats.total} 条（评论 ${stats.comments}｜送礼 ${stats.gifts}｜下单/购车 ${stats.orders}｜进场 ${stats.joins}）`,
      `- 互动/转化高峰时段：${stats.peakWindow}`,
      `- 运营建议：可在高峰时段前提前触发主打商品讲解与互动话术，并将高频观众提问补充到本地知识库中提升下场回复精准度。`,
    ].join('\n');
    notify('success', '已生成本场本地统计复盘报告');
    return { report };
  };

  const handleSetDefaultAvatarImage = async (dataUrl: string) => {
    const bridge = getDesktopBridge();
    if (bridge) {
      await bridge.saveDefaultAvatar(dataUrl).catch(() => {});
    }
    setProfiles((prev) => prev.map((p) => (p.builtIn ? { ...p, avatarImageUri: dataUrl } : p)));
    updateChannel(activeChannel.id, { avatarImageUri: dataUrl });
    notify('success', '已永久设为标准默认数字人角色形象！');
  };

  const handleBindChannelToObs = async (ch: LiveChannel) => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    if (!obsStatus.connected) {
      setWorkspace('output');
      notify(
        'warn',
        'OBS 尚未连接，已为您切换到「推流输出」页面（推荐使用免装 OBS 的内置虚拟摄像头，或在此一键连接 OBS）'
      );
      return;
    }
    const res = await bridge.obsBindChannel({
      channelId: ch.id,
      channelName: ch.name,
      width: ch.aspect === 'portrait' ? 1080 : 1920,
      height: ch.aspect === 'portrait' ? 1920 : 1080,
      switchToScene: true,
    });
    if (res.ok) {
      notify('success', `已在 OBS 自动创建并切换至场景「${res.sceneName}」`);
    } else {
      notify('error', `推送到 OBS 失败：${res.error}`);
    }
  };

  const handleStartRtmp = async (ch: LiveChannel) => {
    const rt = getOrCreateRuntime(ch.id);
    const res = await rt.startDirectRtmp(stageRefs.current[ch.id] ?? null, {
      rtmpUrl: ch.rtmpUrl,
      streamKey: ch.rtmpKey,
      ffmpegPath: obsConfig.ffmpegPath,
    });
    if (res.ok) {
      notify('success', `${ch.name} RTMP 直推已启动`);
    } else {
      notify('error', res.error || '启动 RTMP 直推失败');
    }
  };

  const handleStopRtmp = async (channelId: string) => {
    await getOrCreateRuntime(channelId).stopDirectRtmp();
    notify('info', '已停止 RTMP 直推');
  };

  const liveCount = channels.filter((c) => c.status === 'live').length;
  const liveElapsedSeconds = channels.reduce((sum, c) => sum + c.elapsedSeconds, 0);
  const totalCost = channels.reduce(
    (acc, c) => {
      const est = estimateSessionCost(c.elapsedSeconds);
      return { credits: acc.credits + est.credits, rmb: acc.rmb + est.rmb };
    },
    { credits: 0, rmb: 0 }
  );

  return (
    <div className="studio-shell">
      <TitleBar
        workspace={workspace}
        hasApiKey={Boolean(activeChannel.apiKey.trim())}
        liveCount={liveCount}
        cpuCores={metrics.cpuCores}
        totalMemoryGb={metrics.totalMemoryGb}
        obsStatus={obsStatus}
        liveElapsedSeconds={liveElapsedSeconds}
        totalCredits={totalCost.credits}
        totalRmb={totalCost.rmb}
        onOpenAbout={() => setWorkspace('about')}
      />

      <div className="studio-body">
        <SidebarNav
          active={workspace}
          onChange={setWorkspace}
          liveCount={liveCount}
          obsConnected={obsStatus.connected}
        />

        <main className="studio-workspace">
          {workspace === 'avatar' && (
            <AvatarStudioView
              isActive={workspace === 'avatar'}
              channels={channels}
              activeChannel={activeChannel}
              vcamStatus={vcamStatus}
              runtimeSnaps={runtimeSnaps}
              stageRefs={stageRefs}
              feeds={feeds}
              assets={assets}
              voices={voices}
              actionLibraries={actionLibraries}
              knowledgeBases={knowledgeBases}
              profiles={profiles}
              onSelectChannel={setActiveId}
              onUpdateChannel={updateChannel}
              onApplyProfileToChannel={handleApplyProfileToChannel}
              onGoToAssets={() => setWorkspace('assets')}
              onToggleLive={(ch) => void handleToggleLive(ch)}
              onSyncAssets={(ch) => void handleSyncAssets(ch)}
              onOpenCollector={(ch) => void handleOpenCollector(ch)}
              onToggleCollectorPreview={(ch) => void handleToggleCollectorPreview(ch)}
              onCloseCollector={(ch) => void handleCloseCollector(ch)}
              onOpenPlatformLogin={(ch) => void handleOpenPlatformLogin(ch)}
              onToggleVcam={(ch) => void handleToggleVcam(ch)}
              onBindObs={(ch) => void handleBindChannelToObs(ch)}
              onSetDefaultAvatarImage={(url) => void handleSetDefaultAvatarImage(url)}
              onSendManualText={(channelId, text, mode, opts) => {
                const ch = channelsRef.current.find((c) => c.id === channelId);
                if (!ch || ch.status !== 'live') {
                  notify('warn', '请先点击开播后再发送口播指令');
                  return;
                }
                const rt = getOrCreateRuntime(channelId);
                if (opts?.interrupt) rt.sendInterrupt();
                rt.sendManualText(text, mode);
                notify('info', `已发送${mode === 'tts' ? '精准朗读' : 'AI 回复'}指令`);
              }}
              onClearFeed={(channelId) => {
                setFeeds((prev) => ({ ...prev, [channelId]: [] }));
                notify('info', '已清空当前频道弹幕流水');
              }}
              onTriggerAction={(channelId, action) => {
                const ch = channelsRef.current.find((c) => c.id === channelId);
                if (!ch || ch.status !== 'live') {
                  notify('warn', '请先点击开播后再触发动作');
                  return;
                }
                const rt = getOrCreateRuntime(channelId);
                const p = rt.triggerAction(action);
                if (p) {
                  void p.then(() => notify('success', `已触发动作：${action}`));
                }
              }}
              onPromptOperation={(channelId, images: PromptOperationImage[]) => {
                const ch = channelsRef.current.find((c) => c.id === channelId);
                if (!ch || ch.status !== 'live') {
                  notify('warn', '请先点击开播后再下发实时换装/换背景指令');
                  return;
                }
                const rt = getOrCreateRuntime(channelId);
                const kindLabel =
                  images[0]?.kind === 'background'
                    ? '换背景'
                    : images[0]?.kind === 'object'
                      ? '展示物品'
                      : '换装';
                notify('info', `正在向 Vidu S3 下发实时${kindLabel}指令（约需 3~6 秒渲染生效）...`);
                void rt
                  .promptOperation(images)
                  .then((res) => {
                    if (res && res.success === false) {
                      notify('error', `实时${kindLabel}失败：${res.message || res.code || '服务端返回失败'}`);
                    } else {
                      notify('success', `实时${kindLabel}指令已生效！`);
                    }
                  })
                  .catch((e) =>
                    notify('error', `实时${kindLabel}失败：${e instanceof Error ? e.message : String(e)}`)
                  );
              }}
              onInterrupt={(channelId) => {
                getOrCreateRuntime(channelId).sendInterrupt();
                notify('info', '已发送打断当前播报指令');
              }}
              onBaselineReset={(channelId) => {
                const p = getOrCreateRuntime(channelId).baselineReset();
                if (p) {
                  void p.then(() => notify('success', '已发送恢复初始形象指令'));
                } else {
                  notify('warn', '当前频道尚未开播');
                }
              }}
              onSwitchAvatar={(channelId, avatarId, switchVideos) => {
                const p = getOrCreateRuntime(channelId).switchAvatar(avatarId, switchVideos);
                if (p) {
                  void p.then(() => notify('success', `已下发切换数字人形象：${avatarId}`));
                } else {
                  notify('warn', '请先开播后再切换数字人形象');
                }
              }}
              onSessionUpdate={(channelId, patch) => {
                const p = getOrCreateRuntime(channelId).updateSessionConfig({ avatar: patch });
                if (p) {
                  void p.then(() => notify('success', '已在线热更新人设/音色参数'));
                } else {
                  notify('warn', '当前频道尚未开播');
                }
              }}
              onSimulateComment={(channelId, user, text, kind = 'comment') => {
                const ch = channelsRef.current.find((c) => c.id === channelId) ?? activeChannel;
                const ev: NormalizedEvent = {
                  id: `sim_${Date.now()}`,
                  channelId,
                  platform: ch.platform,
                  kind,
                  user,
                  body: text,
                  gift: kind === 'gift' ? text : undefined,
                  count: kind === 'gift' ? 1 : undefined,
                  timestamp: Date.now(),
                };
                const res = processIncomingDanmaku(channelId, ev, false);
                if (!res.accepted) {
                  notify('warn', `模拟弹幕被过滤：${res.reason}`);
                } else {
                  notify('success', `模拟${kind === 'gift' ? '礼物' : '弹幕'}已投递给数字人`);
                }
              }}
              onUpdateModeration={(channelId, patch) => {
                const ch = channelsRef.current.find((c) => c.id === channelId);
                const cur = ch?.danmakuModeration ?? DEFAULT_DANMAKU_MODERATION;
                updateChannel(channelId, { danmakuModeration: { ...cur, ...patch } });
              }}
              onBlockUser={(channelId, username) => {
                const ch = channelsRef.current.find((c) => c.id === channelId);
                const cur = ch?.danmakuModeration ?? DEFAULT_DANMAKU_MODERATION;
                if (!cur.blockedUsers.includes(username)) {
                  updateChannel(channelId, {
                    danmakuModeration: { ...cur, blockedUsers: [...cur.blockedUsers, username] },
                  });
                  notify('info', `已将用户「${username}」加入黑名单`);
                }
              }}
              onUnblockUser={(channelId, username) => {
                const ch = channelsRef.current.find((c) => c.id === channelId);
                const cur = ch?.danmakuModeration ?? DEFAULT_DANMAKU_MODERATION;
                updateChannel(channelId, {
                  danmakuModeration: {
                    ...cur,
                    blockedUsers: cur.blockedUsers.filter((u) => u !== username),
                  },
                });
                notify('info', `已将用户「${username}」移出黑名单`);
              }}
              onTriggerLinkageRule={(ch, rule, sourceLabel) =>
                triggerLinkageRule(ch, rule, sourceLabel)
              }
              sessionArchiveStats={getSessionArchiveStats(activeChannel.id)}
              onGenerateLiveReview={handleGenerateLiveReview}
              onClearSessionArchive={(channelId) => {
                sessionArchivesRef.current[channelId] = [];
                notify('info', '已清空本场互动存档');
              }}
              onNotify={notify}
            />
          )}

          {workspace === 'assets' && (
            <AssetsCenterView
              channel={activeChannel}
              profiles={profiles}
              assets={assets}
              voices={voices}
              actionLibraries={actionLibraries}
              knowledgeBases={knowledgeBases}
              onSaveProfile={handleSaveProfile}
              onDeleteProfile={handleDeleteProfile}
              onApplyProfileToChannel={handleApplyProfileToChannel}
              onUpdateChannel={updateChannel}
              onRefreshAll={() => void handleSyncAssets(activeChannel)}
              onNotify={notify}
            />
          )}

          {workspace === 'output' && (
            <OutputCenterView
              channels={channels}
              vcamStatus={vcamStatus}
              obsConfig={obsConfig}
              obsStatus={obsStatus}
              rtmpStatuses={rtmpStatuses}
              onToggleVcam={(ch) => void handleToggleVcam(ch)}
              onRefreshVcam={() => {
                const bridge = getDesktopBridge();
                if (bridge) void bridge.vcamGetStatus().then(setVcamStatus);
              }}
              onUpdateObsConfig={(patch) => setObsConfig((prev) => ({ ...prev, ...patch }))}
              onObsStatusChange={setObsStatus}
              onUpdateChannel={updateChannel}
              onBindChannelToObs={(ch) => void handleBindChannelToObs(ch)}
              onStartRtmp={(ch) => void handleStartRtmp(ch)}
              onStopRtmp={(id) => void handleStopRtmp(id)}
              onNotify={notify}
            />
          )}

          {workspace === 'history' && (
            <HistoryBillingView channel={activeChannel} onNotify={notify} />
          )}

          {workspace === 'about' && <AboutView />}
        </main>
      </div>

      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.type}`}>
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}