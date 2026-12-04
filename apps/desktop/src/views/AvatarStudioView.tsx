import React, { useState } from 'react';
import {
  estimateSessionCost,
  getProviderCapabilities,
  type ActionLibrary,
  type AvatarAsset,
  type KnowledgeBase,
  type PromptOperationImage,
} from '@vidus3/vidu-sdk';
import {
  DEFAULT_BLOCK_WORDS,
  DEFAULT_PLATFORM_RULES,
  PRESET_BLOCK_WORD_CATEGORIES,
  type PlatformId,
} from '@vidus3/interaction-engine';
import { MicDirectorCard } from '../components/MicDirectorCard';
import { getVoiceDisplayName, OFFICIAL_PRICING_NOTES, OFFICIAL_QUICK_ACTIONS } from '../data/officialCatalog';
import type { ChannelRuntimeSnapshot } from '../services/channelRuntime';
import type { VirtualCamStatus } from '../services/desktopApi';
import {
  DEFAULT_DANMAKU_MODERATION,
  formatDuration,
  type CharacterProfile,
  type DanmakuFeedItem,
  type DanmakuModerationConfig,
  type LiveChannel,
  type LiveLinkageRule,
} from '../types/studio';

interface AvatarStudioViewProps {
  isActive?: boolean;
  channels: LiveChannel[];
  activeChannel: LiveChannel;
  vcamStatus: VirtualCamStatus | null;
  onSelectChannel: (id: string) => void;
  onUpdateChannel: (id: string, patch: Partial<LiveChannel>) => void;
  onToggleLive: (channel: LiveChannel) => void;
  onToggleVcam: (channel: LiveChannel) => void;
  onSyncAssets: (channel: LiveChannel) => void;
  onOpenCollector: (channel: LiveChannel) => void;
  onOpenPlatformLogin: (channel: LiveChannel) => void;
  onToggleCollectorPreview: (channel: LiveChannel) => void;
  onCloseCollector: (channel: LiveChannel) => void;
  sessionArchiveStats: {
    total: number;
    comments: number;
    gifts: number;
    orders: number;
    joins: number;
    peakWindow: string;
  };
  onGenerateLiveReview: (
    channel: LiveChannel
  ) => Promise<{ report: string } | null>;
  onClearSessionArchive: (channelId: string) => void;
  onSetDefaultAvatarImage: (dataUrl: string) => void;
  onSendManualText: (
    channelId: string,
    text: string,
    mode: 'auto' | 'msg' | 'tts' | 'dialog',
    opts?: { interrupt?: boolean }
  ) => void;
  onClearFeed: (channelId: string) => void;
  onTriggerAction: (channelId: string, actionText: string) => void;
  onInterrupt: (channelId: string) => void;
  onBaselineReset: (channelId: string) => void;
  onPromptOperation: (channelId: string, images: PromptOperationImage[]) => void;
  onSwitchAvatar: (channelId: string, avatarId: string, switchVideos: string[]) => void;
  onSessionUpdate: (channelId: string, patch: { persona?: string; voice?: string }) => void;
  onBindObs: (channel: LiveChannel) => void;
  onSimulateComment: (channelId: string, user: string, text: string, kind?: 'comment' | 'gift') => void;
  onUpdateModeration: (channelId: string, patch: Partial<DanmakuModerationConfig>) => void;
  onBlockUser: (channelId: string, username: string) => void;
  onUnblockUser: (channelId: string, username: string) => void;
  onTriggerLinkageRule: (channel: LiveChannel, rule: LiveLinkageRule, sourceLabel: string) => void;
  onNotify: (type: 'info' | 'success' | 'warn' | 'error', text: string) => void;
  runtimeSnaps: Record<string, ChannelRuntimeSnapshot>;
  stageRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  feeds: Record<string, DanmakuFeedItem[]>;
  assets: AvatarAsset[];
  voices: string[];
  actionLibraries: ActionLibrary[];
  knowledgeBases: KnowledgeBase[];
  profiles: CharacterProfile[];
  onApplyProfileToChannel: (profile: CharacterProfile) => void;
  onGoToAssets: () => void;
}

export const AvatarStudioView = React.memo(function AvatarStudioView(props: AvatarStudioViewProps) {
  const { activeChannel, channels, runtimeSnaps, vcamStatus } = props;
  const [viewMode, setViewMode] = useState<'single' | 'multiview'>('single');
  const [rightTab, setRightTab] = useState<'director' | 'linkage' | 'audio' | 'danmaku' | 'setup'>('director');
  const [speechText, setSpeechText] = useState('');
  const [speechMode, setSpeechMode] = useState<'auto' | 'msg' | 'tts' | 'dialog'>('auto');
  const [actionText, setActionText] = useState('');
  const [refImgUri, setRefImgUri] = useState('');
  const [refImgKind, setRefImgKind] = useState<'background' | 'garment' | 'object'>('garment');
  const [refImgPrompt, setRefImgPrompt] = useState('');
  const [switchTargetAvatar, setSwitchTargetAvatar] = useState('');
  const [switchVideoUrl, setSwitchVideoUrl] = useState('');
  const [simUser, setSimUser] = useState('抖音榜一大哥');
  const [simText, setSimText] = useState('');
  const [simKind, setSimKind] = useState<'comment' | 'gift'>('comment');
  const [customWordInput, setCustomWordInput] = useState('');
  const [showPresetWords, setShowPresetWords] = useState(false);
  const [showBlacklistPanel, setShowBlacklistPanel] = useState(false);
  const [showReplyStrategy, setShowReplyStrategy] = useState(false);
  const [showStageDanmaku, setShowStageDanmaku] = useState(true);
  const [blacklistInput, setBlacklistInput] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewReport, setReviewReport] = useState<{
    report: string;
    createdAt: string;
  } | null>(null);

  const moderationCfg: DanmakuModerationConfig = {
    ...DEFAULT_DANMAKU_MODERATION,
    ...(activeChannel.danmakuModeration ?? {}),
    filters: {
      ...DEFAULT_DANMAKU_MODERATION.filters!,
      ...(activeChannel.danmakuModeration?.filters ?? {}),
    },
  };

  const handleAddCustomBlockWords = () => {
    const tokens = customWordInput
      .split(/[,，、;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    const existingLower = new Set(moderationCfg.customBlockWords.map((w) => w.toLowerCase()));
    const fresh = tokens.filter((t) => !existingLower.has(t.toLowerCase()));
    if (fresh.length === 0) {
      props.onNotify('info', '输入的违规词已在自定义列表中');
      setCustomWordInput('');
      return;
    }
    props.onUpdateModeration(activeChannel.id, {
      customBlockWords: [...fresh, ...moderationCfg.customBlockWords],
    });
    setCustomWordInput('');
    props.onNotify('success', `已添加 ${fresh.length} 个自定义违规词`);
  };

  const handleRemoveCustomBlockWord = (word: string) => {
    props.onUpdateModeration(activeChannel.id, {
      customBlockWords: moderationCfg.customBlockWords.filter((w) => w !== word),
    });
  };

  const boundKbName = props.knowledgeBases.find((k) => k.id === activeChannel.knowledgeBaseId)?.name;
  const boundActionName = props.actionLibraries.find((a) => a.id === activeChannel.actionLibraryId)?.name;
  const localKbChars = (activeChannel.localKnowledgeText ?? '').trim().length;
  const hasAvatarReady = Boolean(activeChannel.avatarId || activeChannel.avatarImageUri);
  const hasKeyReady = Boolean(activeChannel.apiKey.trim());
  const isStudioReady = hasAvatarReady && hasKeyReady && Boolean(activeChannel.voice);
  const missingReadyItems = [
    !hasAvatarReady ? '角色形象' : '',
    !hasKeyReady ? 'API Key' : '',
    !activeChannel.voice ? '音色' : '',
  ].filter(Boolean);

  // 供换装联动/参考图快速选择的资产库图片列表
  const assetImageOptions = [
    ...props.profiles
      .filter((p) => p.avatarImageUri)
      .map((p) => ({ label: `角色图：${p.name}`, uri: p.avatarImageUri })),
    ...props.assets
      .filter((a) => a.image_uri)
      .map((a) => ({ label: `云端形象：${a.name}`, uri: a.image_uri! })),
  ];

  const handleLinkageLocalImage = (ruleId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      props.onNotify('warn', '参考图不能超过 15MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateLinkageRule(ruleId, { editingRefImage: reader.result });
        props.onNotify('success', `已为换装规则载入本地图片：${file.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const snap = runtimeSnaps[activeChannel.id];
  const caps = getProviderCapabilities(activeChannel.region, activeChannel.voiceProvider);
  const feed = props.feeds[activeChannel.id] ?? [];
  const activeCost = estimateSessionCost(activeChannel.elapsedSeconds);
  const platformRule = DEFAULT_PLATFORM_RULES[activeChannel.platform] ?? DEFAULT_PLATFORM_RULES.douyin;
  const vcamOnThisChannel = Boolean(vcamStatus?.active && vcamStatus.channelId === activeChannel.id);

  const handleLocalRefImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRefImgUri(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleDefaultAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        props.onSetDefaultAvatarImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateLinkageRule = (ruleId: string, patch: Partial<LiveLinkageRule>) => {
    const next = activeChannel.linkageRules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r));
    props.onUpdateChannel(activeChannel.id, { linkageRules: next });
  };

  const addLinkageRule = () => {
    const fresh: LiveLinkageRule = {
      id: `link-${Date.now()}`,
      name: `自定义联动 #${activeChannel.linkageRules.length + 1}`,
      enabled: true,
      triggerType: 'any',
      keywords: '试穿2号,礼花',
      avatarScript: '收到啦！马上给家人们展示这套穿搭效果！',
      editingEnabled: true,
      editingPrompt: '保持人物面部与动作不变，实时换装为休闲白色西装外套',
      editingRefImage: '',
      durationSeconds: 45,
    };
    props.onUpdateChannel(activeChannel.id, { linkageRules: [fresh, ...activeChannel.linkageRules] });
  };

  return (
    <div className="studio-three-col">
      {/* Left: Channel Matrix List */}
      <aside className="pane-left">
        <div className="pane-header">
          <div>
            <div className="pane-title">直播频道</div>
            <div className="pane-sub">开源版单频道 · 自填 Key 直连</div>
          </div>
        </div>
        <div className="channel-list">
          {channels.map((ch) => {
            const cSnap = runtimeSnaps[ch.id];
            const cost = estimateSessionCost(ch.elapsedSeconds);
            const isActive = ch.id === activeChannel.id;
            return (
              <div
                key={ch.id}
                className={`ch-card ${isActive ? 'active' : ''}`}
                onClick={() => props.onSelectChannel(ch.id)}
              >
                <div className="ch-card-top">
                  <span className="ch-name">{ch.name}</span>
                  <span className={`pill ${ch.status === 'live' ? 'pill-live' : ch.status === 'starting' ? 'pill-warn' : 'pill-idle'}`}>
                    {ch.status === 'live' ? 'LIVE' : ch.status === 'starting' ? '建连中' : '待机'}
                  </span>
                </div>
                <div className="ch-meta">
                  <span>{DEFAULT_PLATFORM_RULES[ch.platform]?.name ?? ch.platform}</span>
                  <span>{ch.region === 'global' ? 'Global 海外' : 'CN 国内'}</span>
                </div>
                <div className="ch-meta">
                  <span className="mono truncate">
                    {ch.roomInput ? `房间: ${ch.roomInput}` : '待填房间号'}
                  </span>
                  <span className="mono">{formatDuration(ch.elapsedSeconds)} · {cost.credits}分</span>
                </div>
                <div className="ch-tags">
                  {(ch.embeddedPreviewOpen || ch.collectorOpen) && (
                    <span className="mini-tag ok">采集({ch.collectorCount})</span>
                  )}
                  {ch.linkageRules.some((r) => r.enabled) && (
                    <span className="mini-tag info">换装联动开</span>
                  )}
                  {cSnap?.rtmpActive && <span className="mini-tag live">RTMP推流</span>}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center: Full-Pipeline Guide + Ready Strip + Avatar Monitor + Live Room Connect + Transport */}
      <section className="pane-center">
        {/* 4-Step Commercial Pipeline Indicator (Correct Real-World Order) */}
        <div className="pipeline-banner">
          <div className={`pipe-node ${isStudioReady ? 'active' : ''}`}>
            <span>1</span> {isStudioReady ? '✓ 资产与角色已就绪' : '配置资产与角色'}
          </div>
          <span className="pipe-arrow">→</span>
          <div className={`pipe-node ${activeChannel.status === 'live' ? 'active' : ''}`}>
            <span>2</span> 一键开播 + 推流摄像头
          </div>
          <span className="pipe-arrow">→</span>
          <div className={`pipe-node ${vcamOnThisChannel || snap?.rtmpActive ? 'active' : ''}`}>
            <span>3</span> 直播伴侣选摄像头开播
          </div>
          <span className="pipe-arrow">→</span>
          <div className={`pipe-node ${activeChannel.embeddedPreviewOpen || activeChannel.collectorOpen ? 'active' : ''}`}>
            <span>4</span> 回填直播间链接自动互动
          </div>
        </div>

        {/* 第 1 步：数字人直播间就绪状态与调用资产条 */}
        <div className="ready-strip">
          <div className="row gap-8 center" style={{ flex: 1, minWidth: 240 }}>
            <span className={isStudioReady ? 'badge-ok' : 'badge-warn'}>
              {isStudioReady ? '✓ 准备就绪 · 可一键开播' : `待完善: ${missingReadyItems.join(' / ')}`}
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                overflow: 'hidden',
                background: '#020617',
                border: '1px solid rgba(59,130,246,0.45)',
                flexShrink: 0,
              }}
            >
              {activeChannel.avatarImageUri && (
                <img
                  src={activeChannel.avatarImageUri}
                  alt="角色"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>
            <select
              className="input"
              style={{ height: 28, padding: '2px 8px', fontSize: 12, maxWidth: 230 }}
              value={activeChannel.activeProfileId || ''}
              onChange={(e) => {
                const picked = props.profiles.find((p) => p.id === e.target.value);
                if (picked) props.onApplyProfileToChannel(picked);
              }}
            >
              {!activeChannel.activeProfileId && (
                <option value="">自定义配置（未绑定方案）</option>
              )}
              {props.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.builtIn ? '【官方】' : '【自定义】'}
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="row gap-6 center" style={{ flexWrap: 'wrap' }}>
            <span className="pill-tag" title="当前直播间使用的 Vidu S3 官方音色">
              音色：{getVoiceDisplayName(activeChannel.voice)}
            </span>
            <span
              className={boundKbName || localKbChars > 0 ? 'badge-ok' : 'pill-tag'}
              title="开播时数字人自动调用的商品话术与知识库"
            >
              知识库：{boundKbName ? `云端:${boundKbName}` : localKbChars > 0 ? `本地话术(${localKbChars}字)` : '未绑定'}
            </span>
            <span className="pill-tag">
              动作：{boundActionName || '自动自然动作'}
            </span>
            <button className="btn btn-secondary btn-xs" onClick={props.onGoToAssets}>
              资产库管理 →
            </button>
          </div>
        </div>

        {/* 第 4 步：直播伴侣开播后，回填直播间链接/房间号接入评论区互动 */}
        <div className="room-bar">
          <div className="room-bar-left">
            <select
              className="compact-select"
              value={activeChannel.platform}
              onChange={(e) =>
                props.onUpdateChannel(activeChannel.id, { platform: e.target.value as PlatformId })
              }
            >
              {Object.values(DEFAULT_PLATFORM_RULES).map((r) => (
                <option key={r.platform} value={r.platform}>
                  {r.name}
                </option>
              ))}
            </select>
            <input
              className="room-input"
              value={activeChannel.roomInput}
              onChange={(e) => props.onUpdateChannel(activeChannel.id, { roomInput: e.target.value })}
              placeholder={
                activeChannel.platform === 'douyin'
                  ? '第 4 步：直播伴侣开播后，粘贴抖音直播间链接或房间号（如 484719048486）连接评论区互动'
                  : activeChannel.platform === 'wechat_channels'
                    ? '第 4 步：粘贴视频号助手直播管理页链接，或直接点击连接后扫码登录视频号助手'
                    : `第 4 步：粘贴 ${platformRule.name} 直播间链接 / 房间号，连接评论区自动互动`
              }
            />
            {activeChannel.region === 'global' && (
              <span
                className="pill-tag"
                style={{
                  background: 'rgba(59, 130, 246, 0.16)',
                  color: '#93c5fd',
                  borderColor: 'rgba(59, 130, 246, 0.35)',
                  whiteSpace: 'nowrap',
                }}
                title="海外直播平台自动适配 Vidu 海外接口 api.vidu.com"
              >
                Global · api.vidu.com
              </span>
            )}
            {activeChannel.collectorOpen ? (
              <>
                <span className="pill pill-ok" style={{ whiteSpace: 'nowrap' }}>
                  已连接 · 采集 {activeChannel.collectorCount} 条
                </span>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => props.onToggleCollectorPreview(activeChannel)}
                  title="仅在需要查看源直播间画面或扫码登录时开启，平时保持隐藏可彻底避免视频解码卡顿"
                >
                  {activeChannel.embeddedPreviewOpen ? '隐藏登录/画面' : '登录/直播画面'}
                </button>
                <button
                  className="btn btn-danger-outline btn-sm"
                  onClick={() => props.onCloseCollector(activeChannel)}
                >
                  断开
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => props.onOpenCollector(activeChannel)}
                >
                  连接直播间互动
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => props.onOpenPlatformLogin(activeChannel)}
                  title="弹出独立平台登录窗口，扫码登录后可完整抓取直播间送礼、下单购物与高质量弹幕"
                >
                  登录平台账号
                </button>
              </>
            )}
          </div>
          <div className="room-bar-right">
            <div className="seg-group">
              <button
                className={`seg-btn ${viewMode === 'single' ? 'active' : ''}`}
                onClick={() => setViewMode('single')}
              >
                单画面
              </button>
              <button
                className={`seg-btn ${viewMode === 'multiview' ? 'active' : ''}`}
                onClick={() => setViewMode('multiview')}
              >
                多画面墙
              </button>
            </div>
            <button
              className={`btn btn-sm ${showStageDanmaku ? 'btn-secondary' : 'btn-ghost'}`}
              onClick={() => setShowStageDanmaku((v) => !v)}
              title="在视频画面右侧实时显示或隐藏弹幕流（自动环形缓存最新 80 条防卡顿）"
            >
              {showStageDanmaku ? '关闭弹幕' : '显示弹幕'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                props.onUpdateChannel(activeChannel.id, {
                  aspect: activeChannel.aspect === 'portrait' ? 'landscape' : 'portrait',
                })
              }
            >
              {activeChannel.aspect === 'portrait' ? '9:16 竖屏' : '16:9 横屏'}
            </button>
          </div>
        </div>

        {/* Stage Monitor Viewport (Vidu S3 Generated Digital Human Output Video + Right-Side Danmaku Dock) */}
        <div className="stage-viewport">
          {viewMode === 'single' ? (
            <>
              <div className={`monitor-frame ${activeChannel.aspect}`}>
              <div
                className="rtc-video-host"
                ref={(el) => {
                  if (props.isActive !== false && el) {
                    props.stageRefs.current[activeChannel.id] = el;
                  }
                }}
              />
              {!snap?.mediaReady && (
                <div className="monitor-overlay">
                  <div className="monitor-badge">
                    数字人实时画面 · {activeChannel.resolution.toUpperCase()}
                  </div>
                  {activeChannel.avatarImageUri ? (
                    <div className="default-avatar-stage-preview">
                      <img src={activeChannel.avatarImageUri} alt="当前数字人形象" />
                      <div className="muted small" style={{ marginTop: 6 }}>
                        当前形象预览 · 点击下方「一键开启数字人直播」开播
                      </div>
                    </div>
                  ) : (
                    <div className="default-avatar-empty-card">
                      <strong>请先选择或导入数字人形象</strong>
                      <div className="muted small">
                        上传一张正面清晰人像，即可一键开启 Vidu S3 实时互动直播。
                      </div>
                    </div>
                  )}
                  <div className="inline-group" style={{ gap: 8 }}>
                    <label className="btn btn-secondary btn-xs file-btn">
                      {activeChannel.avatarImageUri ? '更换角色形象图' : '导入角色形象图'}
                      <input type="file" accept="image/*" hidden onChange={handleDefaultAvatarUpload} />
                    </label>
                  </div>
                  {activeChannel.status === 'starting' && (
                    <div className="pipeline-steps">
                      <span className={`step ${snap?.sessionCreated ? 'done' : ''}`}>1. 创建会话</span>
                      <span className="step-arrow">→</span>
                      <span className={`step ${snap?.controlState === 'ready' ? 'done' : ''}`}>
                        2. 连接控制
                      </span>
                      <span className="step-arrow">→</span>
                      <span className={`step ${snap?.rtcJoined ? 'done' : ''}`}>3. 接收实时画面</span>
                    </div>
                  )}
                  {snap?.lastError && <div className="monitor-error">{snap.lastError}</div>}
                </div>
              )}
              {snap?.lastTranscription && (
                <div className="subtitle-bar">
                  <span className="sub-role">
                    {snap.lastTranscription.role === 'avatar' ? '主播' : '观众'}
                  </span>
                  <span>{snap.lastTranscription.text}</span>
                </div>
              )}
              </div>
              {showStageDanmaku && (
                <div className="stage-danmaku-dock" aria-label="画面右侧实时弹幕">
                  <div className="stage-danmaku-head">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>实时弹幕</span>
                        <span
                          className={`pill ${snap?.avatarSpeaking ? 'pill-live' : 'pill-idle'}`}
                          style={{ fontSize: 10, padding: '1px 6px' }}
                        >
                          {snap?.avatarSpeaking ? '主播说话中' : '等待回复'}
                        </span>
                      </div>
                      <div
                        className="tiny-hint"
                        style={{ marginTop: 2 }}
                        title="仅保留最新 80 条在内存与界面中显示，旧弹幕自动销毁释放内存，长时间直播不卡顿"
                      >
                        累计 {activeChannel.collectorCount} · 保留最新 {feed.length}/80
                      </div>
                    </div>
                    <div className="inline-group" style={{ gap: 4 }}>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => props.onClearFeed(activeChannel.id)}
                        title="清空当前显示的弹幕缓存"
                      >
                        清空
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => setShowStageDanmaku(false)}
                        title="隐藏右侧弹幕"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="stage-danmaku-list">
                    {feed.length === 0 ? (
                      <div className="empty-box" style={{ padding: '20px 8px' }}>
                        连接直播间后，观众弹幕与礼物将在此实时滚动，自动清理旧缓存不卡顿。
                      </div>
                    ) : (
                      feed.map((ev) => {
                        const isBlocked =
                          ev.moderationResult?.accepted === false &&
                          (ev.moderationResult.reason?.startsWith('BLOCKED_USER:') ||
                            ev.moderationResult.reason?.startsWith('BLOCKED_WORD:'));
                        return (
                          <div
                            key={ev.id}
                            className={`stage-danmaku-item ${ev.kind === 'gift' ? 'gift' : ''} ${isBlocked ? 'blocked' : ''}`}
                          >
                            <div className="kv-row" style={{ gap: 4, marginBottom: 2 }}>
                              <span style={{ color: '#93c5fd', fontWeight: 600, fontSize: 11.5 }}>
                                {ev.user}
                              </span>
                              <button
                                className="btn btn-ghost btn-xs"
                                style={{ padding: '0 4px', fontSize: 10, color: '#fca5a5' }}
                                onClick={() => props.onBlockUser(activeChannel.id, ev.user)}
                                title={`拉黑用户 ${ev.user}`}
                              >
                                拉黑
                              </button>
                            </div>
                            <div style={{ color: isBlocked ? '#94a3b8' : '#e2e8f0' }}>
                              {ev.kind === 'gift' ? `🎁 送出 ${ev.gift || ev.body}` : ev.body}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="multiview-grid">
              {channels.map((ch) => {
                const cSnap = runtimeSnaps[ch.id];
                return (
                  <div
                    key={ch.id}
                    className={`mv-tile ${ch.id === activeChannel.id ? 'selected' : ''}`}
                    onClick={() => props.onSelectChannel(ch.id)}
                  >
                    <div
                      className="rtc-video-host"
                      ref={(el) => {
                        if (props.isActive !== false && el) {
                          props.stageRefs.current[ch.id] = el;
                        }
                      }}
                    />
                    <div className="mv-header">
                      <span>{ch.name}</span>
                      <span className={`pill ${ch.status === 'live' ? 'pill-live' : 'pill-idle'}`}>
                        {ch.status === 'live' ? formatDuration(ch.elapsedSeconds) : '待机'}
                      </span>
                    </div>
                    {!cSnap?.mediaReady && (
                      <div className="mv-placeholder">
                        {ch.roomInput ? `房间 ${ch.roomInput}` : '待开播'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Transport Bar (Built-in Virtual Camera First + OBS Compatible) */}
        <div className="transport-bar">
          <div className="transport-left">
            <button
              className={`btn ${activeChannel.status === 'live' ? 'btn-danger' : 'btn-primary'}`}
              disabled={activeChannel.status === 'starting'}
              onClick={() => props.onToggleLive(activeChannel)}
            >
              {activeChannel.status === 'live'
                ? '停止数字人直播'
                : activeChannel.status === 'starting'
                  ? '正在建连 Vidu S3...'
                  : '一键开启数字人直播'}
            </button>
            <button
              className={`btn ${vcamOnThisChannel ? 'btn-danger-outline' : 'btn-secondary'}`}
              onClick={() => props.onToggleVcam(activeChannel)}
              title="内置 MIT 虚拟摄像头驱动，无需安装 OBS，直接在抖音直播伴侣选择 Vidu S3 Virtual Camera"
            >
              {vcamOnThisChannel ? '虚拟摄像头输出中 (点击停止)' : '开启内置虚拟摄像头 (免OBS)'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => props.onBindObs(activeChannel)}
              title="也支持一键绑定 OBS 场景推流"
            >
              同步 OBS
            </button>
          </div>
          <div className="transport-center mono">
            <span>{formatDuration(activeChannel.elapsedSeconds)}</span>
            <span>·</span>
            <span>预估 {activeCost.credits}分 (¥{activeCost.rmb.toFixed(2)})</span>
            {snap?.officialBilling && (
              <span className="ok-text">
                · 结算 {snap.officialBilling.billedSeconds}s / {snap.officialBilling.creditsCost}分
              </span>
            )}
          </div>
          <div className="transport-right">
            <button
              className="btn btn-ghost btn-sm"
              disabled={activeChannel.status !== 'live'}
              onClick={() => props.onBaselineReset(activeChannel.id)}
            >
              姿态复位
            </button>
            <button
              className="btn btn-danger-outline btn-sm"
              disabled={activeChannel.status !== 'live'}
              onClick={() => props.onInterrupt(activeChannel.id)}
            >
              立即打断
            </button>
          </div>
        </div>
      </section>

      {/* Right: 5-Tab Friendly Director Inspector */}
      <aside className="pane-right">
        <div className="inspector-tabs">
          <button className={`tab-btn ${rightTab === 'director' ? 'active' : ''}`} onClick={() => setRightTab('director')}>
            导播
          </button>
          <button className={`tab-btn ${rightTab === 'linkage' ? 'active' : ''}`} onClick={() => setRightTab('linkage')}>
            联动
          </button>
          <button className={`tab-btn ${rightTab === 'audio' ? 'active' : ''}`} onClick={() => setRightTab('audio')}>
            麦控
          </button>
          <button className={`tab-btn ${rightTab === 'danmaku' ? 'active' : ''}`} onClick={() => setRightTab('danmaku')}>
            风控/复盘
          </button>
          <button className={`tab-btn ${rightTab === 'setup' ? 'active' : ''}`} onClick={() => setRightTab('setup')}>
            设定
          </button>
        </div>

        <div className="inspector-body">
          {rightTab === 'director' && (
            <div className="stack">
              <div className="card">
                <div className="card-title-row">
                  <div className="card-title">S3 Avatar 6 大场景快选（一键套用人设与音色）</div>
                  <span className="pill pill-ok">全开放</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                  {[
                    { id: 'preset-official-xiaowei', label: '电商带货', desc: '小香风/话术' },
                    { id: 'preset-official-wenshuyao', label: '品牌高定', desc: '设计师御姐' },
                    { id: 'preset-official-suwanning', label: '娱乐互动', desc: '元气甜妹' },
                    { id: 'preset-official-companion', label: '情感陪伴', desc: '1v1 虚拟伴侣' },
                    { id: 'preset-official-ip-npc', label: '影游 IP', desc: '国风剧情NPC' },
                    { id: 'preset-official-enterprise-card', label: '企业名片', desc: '专业顾问' },
                  ].map((sc) => {
                    const prof = props.profiles.find((p) => p.id === sc.id);
                    const isCurrent = Boolean(prof && activeChannel.persona === prof.persona);
                    return (
                      <button
                        key={sc.id}
                        className={`btn btn-xs ${isCurrent ? 'btn-primary' : 'btn-secondary'}`}
                        style={{
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          padding: '6px 8px',
                          height: 'auto',
                        }}
                        title={`一键套用「${sc.label}」官方场景预设`}
                        onClick={() => {
                          if (prof) {
                            props.onApplyProfileToChannel(prof);
                          }
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: 12 }}>{sc.label}</span>
                        <span className="muted" style={{ fontSize: 10, fontWeight: 400 }}>
                          {sc.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card">
                <div className="card-title">实时对话与精准口播</div>
                <div className="field-row">
                  <select
                    value={speechMode}
                    onChange={(e) => setSpeechMode(e.target.value as 'auto' | 'msg' | 'tts' | 'dialog')}
                  >
                    <option value="auto">自然对话（智能推荐）</option>
                    <option value="msg" disabled={!caps.supportsTextMsg}>
                      自由问答互动（由 AI 结合人设回答）
                    </option>
                    <option value="tts" disabled={!caps.supportsTextTts}>
                      精准朗读口播稿（一字不差念出来）
                    </option>
                    <option value="dialog" disabled={!caps.supportsTextDialog}>
                      纯语音对话模式
                    </option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={speechText}
                  onChange={(e) => setSpeechText(e.target.value)}
                  placeholder="输入要让数字人回答的问题，或选「精准朗读口播稿」直接念带货话术..."
                />
                <button
                  className="btn btn-primary btn-sm full"
                  disabled={activeChannel.status !== 'live' || !speechText.trim()}
                  onClick={() => {
                    props.onSendManualText(activeChannel.id, speechText.trim(), speechMode);
                    setSpeechText('');
                  }}
                >
                  发送给数字人
                </button>
              </div>

              <div className="card">
                <div className="card-title">一键官方动作与微表情（S3 实时互动）</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 6,
                    marginBottom: 8,
                  }}
                >
                  {OFFICIAL_QUICK_ACTIONS.map((qa) => (
                    <button
                      key={qa.label}
                      className="btn btn-ghost btn-xs"
                      disabled={activeChannel.status !== 'live'}
                      onClick={() => props.onTriggerAction(activeChannel.id, qa.action)}
                      title={qa.action}
                      style={{ justifyContent: 'flex-start', padding: '5px 8px' }}
                    >
                      <span className="pill-tag" style={{ fontSize: 10, padding: '1px 5px', marginRight: 4 }}>
                        {qa.tag}
                      </span>
                      <span>{qa.label}</span>
                    </button>
                  ))}
                </div>
                <div className="inline-group">
                  <input
                    value={actionText}
                    onChange={(e) => setActionText(e.target.value)}
                    placeholder="自定义动作：例如向镜头比心微笑、举起展示产品"
                  />
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={activeChannel.status !== 'live' || !actionText.trim()}
                    onClick={() => {
                      props.onTriggerAction(activeChannel.id, actionText.trim());
                      setActionText('');
                    }}
                  >
                    触发
                  </button>
                </div>
              </div>

              <div className="card">
                <div className="card-title">直播中实时换装 / 换背景 / 展示商品</div>
                <div className="hint">开播中上传商品/服装/背景参考图，数字人实时无缝换装或换景。</div>
                <div className="field-grid-2">
                  <select
                    value={refImgKind}
                    onChange={(e) =>
                      setRefImgKind(e.target.value as 'background' | 'garment' | 'object')
                    }
                  >
                    <option value="garment">实时换装</option>
                    <option value="background">更换背景</option>
                    <option value="object">手持展示商品</option>
                  </select>
                  <label className="btn btn-ghost btn-sm file-btn">
                    本地选图
                    <input type="file" accept="image/*" hidden onChange={handleLocalRefImage} />
                  </label>
                </div>
                <input
                  value={refImgUri}
                  onChange={(e) => setRefImgUri(e.target.value)}
                  placeholder="图片 URL 或点击上方「本地选图」"
                />
                <input
                  value={refImgPrompt}
                  onChange={(e) => setRefImgPrompt(e.target.value)}
                  placeholder="说明，如：换上这件法式连衣裙 / 切换高端展厅背景"
                />
                <button
                  className="btn btn-secondary btn-sm full"
                  disabled={activeChannel.status !== 'live' || !refImgUri.trim()}
                  onClick={() =>
                    props.onPromptOperation(activeChannel.id, [
                      {
                        image_id: `op_${Date.now()}`,
                        image_uri: refImgUri.trim(),
                        kind: refImgKind,
                        user_text: refImgPrompt.trim() || undefined,
                      },
                    ])
                  }
                >
                  立即执行实时换装/换景
                </button>
              </div>

              <div className="card">
                <div className="card-title">直播中切换形象与热更新</div>
                <div className="field-grid-2">
                  <select
                    value={switchTargetAvatar}
                    onChange={(e) => setSwitchTargetAvatar(e.target.value)}
                  >
                    <option value="">选择目标形象资产...</option>
                    {props.assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name || a.id}
                      </option>
                    ))}
                  </select>
                  <input
                    value={switchVideoUrl}
                    onChange={(e) => setSwitchVideoUrl(e.target.value)}
                    placeholder="转场视频 URL (必填)"
                  />
                </div>
                <div className="field-grid-2">
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={activeChannel.status !== 'live' || !switchTargetAvatar || !switchVideoUrl.trim()}
                    onClick={() =>
                      props.onSwitchAvatar(activeChannel.id, switchTargetAvatar, [switchVideoUrl.trim()])
                    }
                  >
                    切换形象
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={activeChannel.status !== 'live' || !caps.supportsSessionUpdate}
                    onClick={() =>
                      props.onSessionUpdate(activeChannel.id, {
                        persona: activeChannel.persona,
                        voice: activeChannel.voice || undefined,
                      })
                    }
                  >
                    热更新人设/音色
                  </button>
                </div>
              </div>
            </div>
          )}

          {rightTab === 'linkage' && (
            <div className="stack">
              <div className="card">
                <div className="kv-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <div className="card-title" style={{ marginBottom: 0 }}>
                    礼物/弹幕触发换装与特效联动
                  </div>
                  <div className="inline-group" style={{ gap: 6 }}>
                    <button
                      className={`btn btn-xs ${
                        activeChannel.autoLinkageEnabled ? 'btn-primary' : 'btn-ghost'
                      }`}
                      onClick={() =>
                        props.onUpdateChannel(activeChannel.id, {
                          autoLinkageEnabled: !activeChannel.autoLinkageEnabled,
                        })
                      }
                    >
                      {activeChannel.autoLinkageEnabled ? '● 联动已开启' : '○ 联动已关闭'}
                    </button>
                    <button className="btn btn-secondary btn-xs" onClick={addLinkageRule}>
                      + 新增规则
                    </button>
                  </div>
                </div>
                <div className="hint" style={{ marginTop: 6 }}>
                  {activeChannel.autoLinkageEnabled
                    ? '已开启自动联动：收到匹配的礼物或弹幕关键词时，自动口播致谢并同步触发换装 / 变身 / 换景。'
                    : '当前已关闭自动联动：直播间礼物与弹幕仅正常回复，不会自动切换服装或背景。'}
                </div>
              </div>

              {activeChannel.linkageRules.map((rule) => (
                <div
                  key={rule.id}
                  className="card"
                  style={{ opacity: activeChannel.autoLinkageEnabled ? 1 : 0.65 }}
                >
                  <div className="kv-row" style={{ marginBottom: 8, gap: 8 }}>
                    <label
                      className="inline-group"
                      style={{ gap: 8, cursor: 'pointer', flex: 1, minWidth: 0 }}
                    >
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => updateLinkageRule(rule.id, { enabled: e.target.checked })}
                      />
                      <strong
                        style={{
                          fontSize: 12.5,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={rule.name}
                      >
                        {rule.name}
                      </strong>
                    </label>
                    <div className="inline-group" style={{ gap: 4, flexShrink: 0 }}>
                      <button
                        className="btn btn-secondary btn-xs"
                        onClick={() => props.onTriggerLinkageRule(activeChannel, rule, '导播台手动测试')}
                      >
                        测试
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        title="删除此联动规则"
                        onClick={() =>
                          props.onUpdateChannel(activeChannel.id, {
                            linkageRules: activeChannel.linkageRules.filter((r) => r.id !== rule.id),
                          })
                        }
                      >
                        删
                      </button>
                    </div>
                  </div>

                  <div className="field-grid-2">
                    <div className="field">
                      <label>触发类型</label>
                      <select
                        value={rule.triggerType}
                        onChange={(e) =>
                          updateLinkageRule(rule.id, {
                            triggerType: e.target.value as 'gift' | 'comment' | 'any',
                          })
                        }
                      >
                        <option value="gift">收到礼物触发</option>
                        <option value="comment">评论关键词触发</option>
                        <option value="any">礼物或评论均可</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>触发关键词（逗号分隔）</label>
                      <input
                        value={rule.keywords}
                        onChange={(e) => updateLinkageRule(rule.id, { keywords: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>数字人自动口播台词</label>
                    <input
                      value={rule.avatarScript}
                      onChange={(e) => updateLinkageRule(rule.id, { avatarScript: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label>同步实时换装 / 卡通变身 / 背景指令</label>
                    <textarea
                      rows={2}
                      value={rule.editingPrompt}
                      onChange={(e) => updateLinkageRule(rule.id, { editingPrompt: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label>参考服装 / 形象图（可直接本地上传或从资产库选，留空则纯文字驱动）</label>
                    <div className="row gap-6 center" style={{ flexWrap: 'wrap', marginBottom: 6 }}>
                      {rule.editingRefImage && (
                        <img
                          src={rule.editingRefImage}
                          alt="参考图"
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 6,
                            objectFit: 'cover',
                            border: '1px solid rgba(148,163,184,0.35)',
                          }}
                        />
                      )}
                      <label className="btn btn-primary btn-xs" style={{ cursor: 'pointer' }}>
                        📁 本地选图
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          onChange={(e) => handleLinkageLocalImage(rule.id, e)}
                        />
                      </label>
                      <select
                        style={{ flex: 1, minWidth: 140 }}
                        value={
                          assetImageOptions.some((o) => o.uri === rule.editingRefImage)
                            ? rule.editingRefImage
                            : ''
                        }
                        onChange={(e) => {
                          if (e.target.value) {
                            updateLinkageRule(rule.id, { editingRefImage: e.target.value });
                          }
                        }}
                      >
                        <option value="">🗂️ 或从资产库选择已有图片...</option>
                        {assetImageOptions.map((o, i) => (
                          <option key={i} value={o.uri}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      {rule.editingRefImage && (
                        <button
                          className="btn btn-ghost btn-xs"
                          onClick={() => updateLinkageRule(rule.id, { editingRefImage: '' })}
                        >
                          清除
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="field">
                    <label>特效持续时长（秒）</label>
                    <input
                      type="number"
                      min={10}
                      max={300}
                      value={rule.durationSeconds}
                      onChange={(e) => updateLinkageRule(rule.id, { durationSeconds: Number(e.target.value) })}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {rightTab === 'audio' && (
            <MicDirectorCard
              key={activeChannel.id}
              channelId={activeChannel.id}
              channelName={activeChannel.name}
              channelLive={activeChannel.status === 'live'}
              audioRouting={activeChannel.audioRouting}
              onUpdateAudio={(patch) =>
                props.onUpdateChannel(activeChannel.id, {
                  audioRouting: { ...activeChannel.audioRouting, ...patch },
                })
              }
              onSendVoiceCommand={(targetChannelId, text, mode) => {
                const targetCh = channels.find((c) => c.id === targetChannelId);
                if (!targetCh || targetCh.status !== 'live') {
                  props.onNotify('warn', `已识别语音指令「${text}」，请先开启对应频道直播后再下发。`);
                  return;
                }
                // 语音输入拥有最高优先级：允许立即打断数字人当前口播，且严格按 targetChannelId 路由绝不串房
                if (mode === 'repeat') {
                  props.onSendManualText(targetChannelId, text, caps.supportsTextTts ? 'tts' : 'auto', {
                    interrupt: true,
                  });
                } else {
                  props.onSendManualText(
                    targetChannelId,
                    `【后台导演麦克风指令】请自然配合执行或回应：${text}`,
                    'auto',
                    { interrupt: true }
                  );
                }
                props.onNotify('success', `已打断并下发麦克风指令至「${targetCh.name}」：${text}`);
              }}
              onTriggerQuickAction={(act) => props.onTriggerAction(activeChannel.id, act)}
              onNotify={props.onNotify}
            />
          )}

          {rightTab === 'danmaku' && (
            <div className="stack">
              {/* 1. 自动弹幕互动状态与总开关 */}
              <div className="card">
                <div className="kv-row" style={{ marginBottom: 6 }}>
                  <label className="inline-group" style={{ gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={moderationCfg.autoInteractEnabled}
                      onChange={(e) =>
                        props.onUpdateModeration(activeChannel.id, {
                          autoInteractEnabled: e.target.checked,
                        })
                      }
                    />
                    <strong>数字人自动回复弹幕与礼物</strong>
                  </label>
                  <span
                    className={`pill ${
                      activeChannel.status === 'live' && moderationCfg.autoInteractEnabled
                        ? 'pill-ok'
                        : 'pill-idle'
                    }`}
                  >
                    {activeChannel.status !== 'live'
                      ? '待开播'
                      : moderationCfg.autoInteractEnabled
                        ? '自动互动中'
                        : '已暂停'}
                  </span>
                </div>
                <div className="inline-group" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span className="pill-tag ok">
                    已回复 {snap?.interactionStats?.dispatchedCount ?? 0} 条
                  </span>
                  <span className="pill-tag warn">
                    已拦截 {snap?.interactionStats?.blockedCount ?? 0} 条
                  </span>
                  <span className="pill-tag">
                    待播队列 {snap?.interactionStats?.queueLength ?? 0}
                  </span>
                  <span className="pill-tag">
                    黑名单 {moderationCfg.blockedUsers.length} 人
                  </span>
                </div>
                {snap?.interactionStats?.lastDispatchedText && (
                  <div className="hint" style={{ marginTop: 6 }}>
                    最近已触发互动：{snap.interactionStats.lastDispatchedText.slice(0, 60)}
                  </div>
                )}
              </div>

              {/* 1.5 直播回话策略设置（源自 vidus 浏览器插件） */}
              <div className="card">
                <div className="kv-row" style={{ marginBottom: showReplyStrategy ? 8 : 0 }}>
                  <div className="card-title" style={{ margin: 0 }}>
                    直播回话策略开关
                  </div>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => setShowReplyStrategy((v) => !v)}
                  >
                    {showReplyStrategy ? '收起策略设置' : '展开策略设置'}
                  </button>
                </div>

                {!showReplyStrategy ? (
                  <div className="inline-group" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    <span className={`pill-tag ${moderationCfg.briefReply ? 'ok' : ''}`}>
                      简短回复 {moderationCfg.briefReply ? '开' : '关'}
                    </span>
                    <span className={`pill-tag ${moderationCfg.giftOnlyAction ? 'ok' : ''}`}>
                      礼物先动作 {moderationCfg.giftOnlyAction ? '开' : '关'}
                    </span>
                    <span className={`pill-tag ${moderationCfg.mergeSameUserComments ? 'ok' : ''}`}>
                      合并刷屏 {moderationCfg.mergeSameUserComments ? '开' : '关'}
                    </span>
                    <span className={`pill-tag ${moderationCfg.broadcastEnabled ? 'ok' : ''}`}>
                      定时播报 {moderationCfg.broadcastEnabled ? `每${moderationCfg.broadcastIntervalMinutes ?? 5}分` : '关'}
                    </span>
                  </div>
                ) : (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="small muted">回复事件类型（勾选表示允许数字人回复）：</div>
                    <div className="inline-group" style={{ gap: 8, flexWrap: 'wrap' }}>
                      {(
                        [
                          ['comment', '评论弹幕'],
                          ['gift', '刷礼物'],
                          ['superchat', '醒目留言'],
                          ['enter', '进场欢迎'],
                          ['follow', '关注感谢'],
                          ['share', '分享感谢'],
                          ['like', '点赞感谢'],
                        ] as const
                      ).map(([kind, label]) => {
                        const filtered = moderationCfg.filters?.[kind] ?? false;
                        return (
                          <label key={kind} className="inline-group small" style={{ gap: 4, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={!filtered}
                              onChange={(e) =>
                                props.onUpdateModeration(activeChannel.id, {
                                  filters: {
                                    ...moderationCfg.filters!,
                                    [kind]: !e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>{label}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="divider" />
                    <label className="inline-group small" style={{ gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={moderationCfg.briefReply ?? true}
                        onChange={(e) =>
                          props.onUpdateModeration(activeChannel.id, { briefReply: e.target.checked })
                        }
                      />
                      <span>长文防拖沓（写诗/讲故事/长文请求自动限制为 2-3 句简短回复）</span>
                    </label>
                    <label className="inline-group small" style={{ gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={moderationCfg.giftOnlyAction ?? true}
                        onChange={(e) =>
                          props.onUpdateModeration(activeChannel.id, { giftOnlyAction: e.target.checked })
                        }
                      />
                      <span>礼物先即时做动作（比心/挥手），稍后合并感谢口播防打断</span>
                    </label>
                    <label className="inline-group small" style={{ gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={moderationCfg.mergeSameUserComments ?? true}
                        onChange={(e) =>
                          props.onUpdateModeration(activeChannel.id, {
                            mergeSameUserComments: e.target.checked,
                          })
                        }
                      />
                      <span>合并同用户连续发言 / 相似刷屏评论，合并成一次自然回复</span>
                    </label>

                    <div className="field-grid-2">
                      <div className="field">
                        <label>最小回话间隔 (毫秒)</label>
                        <input
                          type="number"
                          min={500}
                          max={30000}
                          step={500}
                          value={moderationCfg.minGapMs ?? 2500}
                          onChange={(e) =>
                            props.onUpdateModeration(activeChannel.id, {
                              minGapMs: Math.max(500, Number(e.target.value) || 2500),
                            })
                          }
                        />
                      </div>
                      <div className="field">
                        <label>冷场暖场触发 (秒)</label>
                        <div className="inline-group" style={{ gap: 6 }}>
                          <input
                            type="checkbox"
                            checked={moderationCfg.idleEnabled ?? true}
                            onChange={(e) =>
                              props.onUpdateModeration(activeChannel.id, {
                                idleEnabled: e.target.checked,
                              })
                            }
                          />
                          <input
                            type="number"
                            min={10}
                            max={300}
                            value={moderationCfg.idleSeconds ?? 25}
                            disabled={!(moderationCfg.idleEnabled ?? true)}
                            onChange={(e) =>
                              props.onUpdateModeration(activeChannel.id, {
                                idleSeconds: Math.max(10, Number(e.target.value) || 25),
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="divider" />
                    <div className="kv-row">
                      <label className="inline-group small" style={{ gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={moderationCfg.broadcastEnabled ?? false}
                          onChange={(e) =>
                            props.onUpdateModeration(activeChannel.id, {
                              broadcastEnabled: e.target.checked,
                            })
                          }
                        />
                        <strong>定时循环播报（话术轮播）</strong>
                      </label>
                      <div className="inline-group small" style={{ gap: 4 }}>
                        <span>每</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          style={{ width: 54 }}
                          value={moderationCfg.broadcastIntervalMinutes ?? 5}
                          onChange={(e) =>
                            props.onUpdateModeration(activeChannel.id, {
                              broadcastIntervalMinutes: Math.max(1, Number(e.target.value) || 5),
                            })
                          }
                        />
                        <span>分钟</span>
                      </div>
                    </div>
                    {moderationCfg.broadcastEnabled && (
                      <div className="field">
                        <label>定时播报话术（每行一条，轮流播报）</label>
                        <textarea
                          rows={3}
                          value={(moderationCfg.broadcastMessages ?? []).join('\n')}
                          onChange={(e) =>
                            props.onUpdateModeration(activeChannel.id, {
                              broadcastMessages: e.target.value
                                .split('\n')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          placeholder="每行输入一条定时播报话术"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. 负面/违规词过滤（预设词库 + 自定义词） */}
              <div className="card">
                <div className="kv-row" style={{ marginBottom: 6 }}>
                  <div className="card-title" style={{ margin: 0 }}>
                    负面 / 违规词过滤
                  </div>
                  <div className="inline-group" style={{ gap: 4 }}>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() => setShowPresetWords((v) => !v)}
                    >
                      {showPresetWords ? '收起预设词库' : `预设词库(${DEFAULT_BLOCK_WORDS.length})`}
                    </button>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() => setShowBlacklistPanel((v) => !v)}
                    >
                      {showBlacklistPanel ? '收起黑名单' : `黑名单(${moderationCfg.blockedUsers.length})`}
                    </button>
                  </div>
                </div>

                <label className="inline-group small" style={{ gap: 6, cursor: 'pointer', marginBottom: 8 }}>
                  <input
                    type="checkbox"
                    checked={moderationCfg.presetBlockWordsEnabled}
                    onChange={(e) =>
                      props.onUpdateModeration(activeChannel.id, {
                        presetBlockWordsEnabled: e.target.checked,
                      })
                    }
                  />
                  <span>
                    启用内置预设违规词库（含防注入、辱骂低俗、涉诈引流、极限词等 {DEFAULT_BLOCK_WORDS.length} 词）
                  </span>
                </label>

                {showPresetWords && (
                  <div className="moderation-preset-box">
                    {PRESET_BLOCK_WORD_CATEGORIES.map((cat) => (
                      <div key={cat.id} className="moderation-cat">
                        <div className="small muted" style={{ marginBottom: 4 }}>
                          {cat.label}（{cat.words.length}）
                        </div>
                        <div className="moderation-tags">
                          {cat.words.map((w) => (
                            <span key={w} className="mod-tag preset">
                              {w}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="inline-group" style={{ marginTop: 6 }}>
                  <input
                    value={customWordInput}
                    onChange={(e) => setCustomWordInput(e.target.value)}
                    placeholder="添加自定义违规词（支持逗号分隔批量添加）"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddCustomBlockWords();
                    }}
                  />
                  <button className="btn btn-secondary btn-sm" onClick={handleAddCustomBlockWords}>
                    添加
                  </button>
                </div>

                {moderationCfg.customBlockWords.length > 0 && (
                  <div className="moderation-tags" style={{ marginTop: 8 }}>
                    {moderationCfg.customBlockWords.map((w) => (
                      <span key={w} className="mod-tag custom">
                        <span>{w}</span>
                        <button
                          className="mod-tag-del"
                          title="移除该自定义违规词"
                          onClick={() => handleRemoveCustomBlockWord(w)}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {showBlacklistPanel && (
                  <div className="moderation-blacklist-box">
                    <div className="small muted" style={{ marginBottom: 6 }}>
                      用户黑名单（拉黑后该观众的弹幕与礼物将自动屏蔽，不触发数字人回复与换装联动）
                    </div>
                    <div className="inline-group" style={{ marginBottom: 8 }}>
                      <input
                        value={blacklistInput}
                        onChange={(e) => setBlacklistInput(e.target.value)}
                        placeholder="输入要拉黑的观众昵称"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && blacklistInput.trim()) {
                            props.onBlockUser(activeChannel.id, blacklistInput.trim());
                            setBlacklistInput('');
                          }
                        }}
                      />
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => {
                          if (!blacklistInput.trim()) return;
                          props.onBlockUser(activeChannel.id, blacklistInput.trim());
                          setBlacklistInput('');
                        }}
                      >
                        拉黑
                      </button>
                    </div>
                    {moderationCfg.blockedUsers.length === 0 ? (
                      <div className="muted small">暂无黑名单用户，可在下方评论区点击「拉黑」一键加入。</div>
                    ) : (
                      <div className="moderation-tags">
                        {moderationCfg.blockedUsers.map((u) => (
                          <span key={u} className="mod-tag blocked-user">
                            <span>{u}</span>
                            <button
                              className="mod-tag-del"
                              title="移出黑名单"
                              onClick={() => props.onUnblockUser(activeChannel.id, u)}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. 模拟观众弹幕 / 刷礼物 */}
              <div className="card">
                <div className="card-title">模拟观众弹幕 / 刷礼物（测试互动、拦截与联动）</div>
                <div className="field-grid-2">
                  <input
                    value={simUser}
                    onChange={(e) => setSimUser(e.target.value)}
                    placeholder="观众昵称"
                  />
                  <select value={simKind} onChange={(e) => setSimKind(e.target.value as 'comment' | 'gift')}>
                    <option value="comment">模拟评论弹幕</option>
                    <option value="gift">模拟刷礼物（触发换装/变身）</option>
                  </select>
                </div>
                <div className="inline-group">
                  <input
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                    placeholder={simKind === 'gift' ? '输入礼物名，如：跑车 / 嘉年华' : '输入弹幕，如：这件衣服什么面料？'}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && simText.trim()) {
                        props.onSimulateComment(activeChannel.id, simUser || '观众', simText.trim(), simKind);
                        setSimText('');
                      }
                    }}
                  />
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      if (!simText.trim()) return;
                      props.onSimulateComment(activeChannel.id, simUser || '观众', simText.trim(), simKind);
                      setSimText('');
                    }}
                  >
                    发送
                  </button>
                </div>
              </div>

              {/* 4. 本场直播效果 AI 复盘统计（替代原重复弹幕列表，弹幕流已固定在视频画面右侧） */}
              <div className="card">
                <div className="card-title-row">
                  <div className="card-title">直播效果 AI 复盘统计</div>
                  <span className="pill pill-ok">已缓存 {props.sessionArchiveStats.total} 条</span>
                </div>
                <div className="muted small" style={{ marginBottom: 8 }}>
                  实时弹幕已固定在中央视频画面右侧；本模块全程静默缓存本场评论、送礼与下单记录，开播后可一键由 AI 分析下单高峰、礼物峰值与粉丝兴趣。
                </div>
                <div className="field-grid-2" style={{ gap: 6, marginBottom: 8 }}>
                  <div className="mini-stat-box" style={{ padding: '6px 8px', borderRadius: 6, background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(148,163,184,0.16)' }}>
                    <div className="muted small">评论 / 进场</div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {props.sessionArchiveStats.comments} / {props.sessionArchiveStats.joins}
                    </div>
                  </div>
                  <div className="mini-stat-box" style={{ padding: '6px 8px', borderRadius: 6, background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(148,163,184,0.16)' }}>
                    <div className="muted small">送礼 / 下单</div>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#fbbf24' }}>
                      {props.sessionArchiveStats.gifts} / {props.sessionArchiveStats.orders}
                    </div>
                  </div>
                </div>
                <div className="muted small" style={{ marginBottom: 8 }}>
                  互动/转化高峰时段：<strong style={{ color: '#e2e8f0' }}>{props.sessionArchiveStats.peakWindow}</strong>
                </div>

                <div className="inline-group" style={{ gap: 6 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={reviewLoading || props.sessionArchiveStats.total === 0}
                    onClick={async () => {
                      setReviewLoading(true);
                      try {
                        const res = await props.onGenerateLiveReview(activeChannel);
                        if (res) {
                          setReviewReport({
                            report: res.report,
                            createdAt: new Date().toLocaleTimeString(),
                          });
                        }
                      } finally {
                        setReviewLoading(false);
                      }
                    }}
                  >
                    {reviewLoading ? '统计生成中...' : '生成本场本地统计复盘'}
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={props.sessionArchiveStats.total === 0}
                    onClick={() => {
                      props.onClearSessionArchive(activeChannel.id);
                      setReviewReport(null);
                    }}
                  >
                    清空缓存
                  </button>
                </div>

                {reviewReport && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 8,
                      background: 'rgba(15,23,42,0.72)',
                      border: '1px solid rgba(56,189,248,0.28)',
                      maxHeight: 240,
                      overflowY: 'auto',
                      whiteSpace: 'pre-wrap',
                      fontSize: 12,
                      lineHeight: 1.55,
                      color: '#e2e8f0',
                    }}
                  >
                    <div className="muted small" style={{ marginBottom: 6, display: 'flex', justifyContent: 'space-between' }}>
                      <span>生成时间：{reviewReport.createdAt}</span>
                    </div>
                    {reviewReport.report}
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'setup' && (
            <div className="stack">
              <div className="card">
                <div className="card-title">开播节点与密钥方式</div>
                <div className="field-grid-2">
                  <div className="field">
                    <label>Vidu 区域节点</label>
                    <select
                      value={activeChannel.region}
                      onChange={(e) =>
                        props.onUpdateChannel(activeChannel.id, {
                          region: e.target.value as 'cn' | 'global',
                        })
                      }
                    >
                      <option value="cn">国内站 (api.vidu.cn)</option>
                      <option value="global">海外站 (api.vidu.com)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>画质清晰度</label>
                    <select
                      value={activeChannel.resolution}
                      onChange={(e) =>
                        props.onUpdateChannel(activeChannel.id, {
                          resolution: e.target.value as '720p' | '1080p' | '2k',
                        })
                      }
                    >
                      <option value="720p">720p 标清</option>
                      <option value="1080p">1080p 高清</option>
                      <option value="2k">2K 超清</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Vidu API Key（本地加密存储，直连官方）</label>
                  <div className="inline-group">
                    <input
                      type="password"
                      value={activeChannel.apiKey}
                      onChange={(e) =>
                        props.onUpdateChannel(activeChannel.id, { apiKey: e.target.value })
                      }
                      placeholder="vda_..."
                    />
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => props.onSyncAssets(activeChannel)}
                    >
                      同步资产
                    </button>
                  </div>
                </div>
              </div>

              <div className="card" style={{ padding: '12px 14px' }}>
                <div className="row between center">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>角色形象、音色、语音模型与人设</div>
                    <div className="hint" style={{ marginTop: 3 }}>
                      统一在左侧「资产库」配置保存，点击「套用」即自动生效。
                    </div>
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={props.onGoToAssets}
                    style={{ flexShrink: 0 }}
                  >
                    前往资产库 →
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
});