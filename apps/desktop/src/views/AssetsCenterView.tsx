import React, { useEffect, useRef, useState } from 'react';
import type {
  ActionItem,
  ActionLibrary,
  ActionType,
  AvatarAsset,
  KnowledgeBase,
  KnowledgeDocument,
  MemoryItem,
} from '@vidus3/vidu-sdk';
import { auditionOfficialVoice } from '../services/channelRuntime';
import { createChannelHttpClient } from '../services/desktopApi';
import {
  getVoiceDisplayName,
  getVoicesByProvider,
  OFFICIAL_PRICING_NOTES,
  OFFICIAL_VOICES,
  resolveValidVoice,
} from '../data/officialCatalog';
import type {
  CharacterProfile,
  LiveChannel,
} from '../types/studio';

interface AssetsCenterViewProps {
  channel: LiveChannel;
  profiles: CharacterProfile[];
  assets: AvatarAsset[];
  voices: string[];
  actionLibraries: ActionLibrary[];
  knowledgeBases: KnowledgeBase[];
  onSaveProfile: (profile: CharacterProfile) => { ok: boolean; reason?: string };
  onDeleteProfile: (id: string) => void;
  onApplyProfileToChannel: (profile: CharacterProfile) => void;
  onUpdateChannel: (id: string, patch: Partial<LiveChannel>) => void;
  onRefreshAll: () => void;
  onNotify: (type: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

function readFileAsDataUrl(file: File, maxMb = 15): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxMb * 1024 * 1024) {
      reject(new Error(`文件过大 (${(file.size / 1024 / 1024).toFixed(1)}MB)，请控制在 ${maxMb}MB 以内`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('文件读取失败'));
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('读取文本文件失败'));
    reader.readAsText(file, 'utf-8');
  });
}

export function AssetsCenterView(props: AssetsCenterViewProps) {
  const { channel, profiles } = props;
  const customProfiles = profiles.filter((p) => !p.builtIn);

  const [activeTab, setActiveTab] = useState<'profiles' | 'knowledge' | 'voices' | 'cloud'>('profiles');
  const [cloudSubTab, setCloudSubTab] = useState<'avatars' | 'actions' | 'memories'>('avatars');
  const [busy, setBusy] = useState(false);
  const [voiceFilterProvider, setVoiceFilterProvider] = useState<'all' | 'qwen_omni' | 'doubao'>('all');
  const [voiceFilterGender, setVoiceFilterGender] = useState<'all' | 'female' | 'male'>('all');
  const [kbPanelSelection, setKbPanelSelection] = useState<'local' | string>('local');
  const [auditioningVoiceId, setAuditioningVoiceId] = useState<string>('');
  const auditionStopRef = useRef<(() => Promise<void>) | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; title: string } | null>(null);
  const [lightboxFullSize, setLightboxFullSize] = useState(false);

  useEffect(() => {
    if (!lightboxImg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImg(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImg]);

  const handleCloudAudition = async (v: (typeof OFFICIAL_VOICES)[number]) => {
    if (auditioningVoiceId === v.id) {
      await auditionStopRef.current?.();
      auditionStopRef.current = null;
      setAuditioningVoiceId('');
      props.onNotify('info', '已停止音色试听');
      return;
    }
    if (!channel.apiKey.trim()) {
      props.onNotify('warn', '请先在「数字人 → 密钥/设定」填入您的 Vidu API Key 即可试听官方真声');
      return;
    }
    if (auditionStopRef.current) {
      await auditionStopRef.current();
      auditionStopRef.current = null;
    }
    setAuditioningVoiceId(v.id);
    props.onNotify('info', `正在连线 Vidu S3 官方试听「${v.name} (${v.gender === 'female' ? '女声' : '男声'})」真声（约 8 秒自动挂断防扣费）...`);
    try {
      const handle = await auditionOfficialVoice({
        region: channel.region,
        apiKey: channel.apiKey.trim(),
        voice: v.id,
        voiceProvider: v.provider,
        sampleLine: v.sampleLine,
        durationMs: 9000,
        onEnded: () => {
          setAuditioningVoiceId((curr) => (curr === v.id ? '' : curr));
          auditionStopRef.current = null;
        },
      });
      auditionStopRef.current = handle.stop;
    } catch (err) {
      setAuditioningVoiceId('');
      props.onNotify('error', `云端音色试听失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Role profile editor state
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    channel.activeProfileId || profiles[0]?.id || ''
  );
  const selectedProfile = profiles.find((p) => p.id === selectedProfileId) ?? profiles[0];

  const [draftName, setDraftName] = useState(selectedProfile?.name ?? '我的自定义主播');
  const [draftTagline, setDraftTagline] = useState(selectedProfile?.tagline ?? '日常互动与带货直播');
  const [draftAvatarId, setDraftAvatarId] = useState(selectedProfile?.avatarId ?? channel.avatarId);
  const [draftAvatarUri, setDraftAvatarUri] = useState(selectedProfile?.avatarImageUri ?? channel.avatarImageUri);
  const [draftVoice, setDraftVoice] = useState(
    resolveValidVoice(selectedProfile?.voice ?? channel.voice, channel.voiceProvider)
  );
  const [draftPersona, setDraftPersona] = useState(selectedProfile?.persona ?? channel.persona);
  const [draftGreeting, setDraftGreeting] = useState(selectedProfile?.greeting ?? '');
  const [draftActionLibId, setDraftActionLibId] = useState(selectedProfile?.actionLibraryId ?? channel.actionLibraryId);
  const [draftKbId, setDraftKbId] = useState(selectedProfile?.knowledgeBaseId ?? channel.knowledgeBaseId);
  const [draftLocalKbText, setDraftLocalKbText] = useState(
    selectedProfile?.knowledgeFaq?.join('\n\n') ?? channel.localKnowledgeText ?? ''
  );

  // Vidu official assets & Knowledge Base states
  const [newAvatarName, setNewAvatarName] = useState('');
  const [newAvatarUri, setNewAvatarUri] = useState('');
  const [cloneVoiceName, setCloneVoiceName] = useState('');
  const [cloneVoiceProvider, setCloneVoiceProvider] = useState<'qwen_omni' | 'doubao'>(
    channel.voiceProvider === 'doubao' ? 'doubao' : 'qwen_omni'
  );
  const [cloneVoiceLang, setCloneVoiceLang] = useState('zh');
  const [cloneAudioUrl, setCloneAudioUrl] = useState('');
  const [cloneText, setCloneText] = useState('');
  const [newLibName, setNewLibName] = useState('');
  const [newLibDesc, setNewLibDesc] = useState('');
  const [selectedLibId, setSelectedLibId] = useState('');
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [actName, setActName] = useState('');
  const [actType, setActType] = useState<ActionType>('composite_poses');
  const [actTrigger, setActTrigger] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [newKbName, setNewKbName] = useState('');
  const [selectedKbId, setSelectedKbId] = useState(channel.knowledgeBaseId || props.knowledgeBases[0]?.id || '');
  const [kbDocs, setKbDocs] = useState<KnowledgeDocument[]>([]);
  const [docUrl, setDocUrl] = useState('');
  const [docName, setDocName] = useState('');
  const [memUserId, setMemUserId] = useState('customer-user-001');
  const [memUserText, setMemUserText] = useState('');
  const [memQuery, setMemQuery] = useState('');
  const [memories, setMemories] = useState<MemoryItem[]>([]);

  const providerVoices = getVoicesByProvider(channel.voiceProvider);

  const loadProfileIntoEditor = (p: CharacterProfile) => {
    setSelectedProfileId(p.id);
    setDraftName(p.name);
    setDraftTagline(p.tagline);
    setDraftAvatarId(p.avatarId);
    setDraftAvatarUri(p.avatarImageUri);
    setDraftVoice(resolveValidVoice(p.voice, channel.voiceProvider));
    setDraftPersona(p.persona);
    setDraftGreeting(p.greeting);
    setDraftActionLibId(p.actionLibraryId);
    setDraftKbId(p.knowledgeBaseId);
    setDraftLocalKbText(p.knowledgeFaq?.join('\n\n') ?? '');
  };

  const getClient = () => {
    if (!channel.apiKey.trim()) {
      throw new Error('当前频道未填写 Vidu API Key，请先在「数字人 → 密钥/设定」填入密钥');
    }
    return createChannelHttpClient({
      region: channel.region,
      apiKey: channel.apiKey.trim(),
    });
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      props.onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadLocalAvatarForProfile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 15);
      setDraftAvatarUri(dataUrl);
      setDraftAvatarId(''); // 优先使用刚上传的本地角色图
      props.onNotify('success', `已加载本地角色图：${file.name}（可直接保存并开播，也可点击上传到 Vidu 云端）`);
    } catch (err) {
      props.onNotify('error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleUploadDraftAvatarToViduCloud = () =>
    run(async () => {
      if (!draftAvatarUri.trim()) {
        throw new Error('请先点击「上传本地角色图」或填写图片 URL');
      }
      const res = await getClient().createAvatarAsset(
        draftAvatarUri.trim(),
        draftName.trim() || `主播_${Date.now()}`
      );
      setDraftAvatarId(res.id);
      props.onRefreshAll();
      props.onNotify('success', `已成功上传为 Vidu 云端形象资产！ID: ${res.id}`);
    });

  const handleUploadLocalTextKnowledge = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (!['txt', 'md', 'csv', 'json'].includes(ext)) {
        props.onNotify(
          'warn',
          '本地直读支持 .txt / .md / .csv / .json 话术文档；若是 PDF/DOCX，请将文档公网链接填入右侧 Vidu 官方云端知识库'
        );
        return;
      }
      const content = await readTextFile(file);
      const merged = [draftLocalKbText.trim(), `【文档：${file.name}】\n${content.trim()}`]
        .filter(Boolean)
        .join('\n\n');
      setDraftLocalKbText(merged);
      props.onUpdateChannel(channel.id, { localKnowledgeText: merged });
      props.onNotify('success', `已导入本地知识文档「${file.name}」并自动绑定到当前直播间！`);
    } catch (err) {
      props.onNotify('error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleCloneAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 15);
      setCloneAudioUrl(dataUrl);
      if (!cloneVoiceName.trim()) {
        const sanitized = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9_]/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 16);
        setCloneVoiceName(sanitized || `voice_${Date.now().toString().slice(-6)}`);
      }
      props.onNotify('success', `已加载本地参考音频：${file.name}，点击「开始克隆音色」即可提交`);
    } catch (err) {
      props.onNotify('error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveCurrentProfile = (applyNow: boolean) => {
    const isEditingBuiltin = Boolean(selectedProfile?.builtIn);
    const id = isEditingBuiltin ? `custom-${Date.now()}` : selectedProfileId || `custom-${Date.now()}`;
    const faqList = draftLocalKbText
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter(Boolean);
    const nextProfile: CharacterProfile = {
      id,
      name: draftName.trim() || '未命名主播',
      builtIn: false,
      tagline: draftTagline.trim() || '自定义数字人方案',
      avatarId: draftAvatarId.trim(),
      avatarImageUri: draftAvatarUri.trim(),
      voice: resolveValidVoice(draftVoice, channel.voiceProvider),
      voiceProvider: channel.voiceProvider,
      persona: draftPersona.trim() || '你是一位自然亲切的直播间数字人主播。',
      greeting: draftGreeting.trim(),
      actionLibraryId: draftActionLibId.trim(),
      knowledgeBaseId: draftKbId.trim(),
      knowledgeFaq: faqList,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const res = props.onSaveProfile(nextProfile);
    if (!res.ok) {
      props.onNotify('warn', res.reason || '保存失败');
      return;
    }
    setSelectedProfileId(nextProfile.id);
    if (applyNow) {
      props.onApplyProfileToChannel(nextProfile);
    } else {
      props.onNotify('success', `角色方案「${nextProfile.name}」已保存到资产库`);
    }
  };

  const handleCreateBlankProfile = () => {
    const freshId = `custom-${Date.now()}`;
    setSelectedProfileId(freshId);
    setDraftName(`自定义主播 #${customProfiles.length + 1}`);
    setDraftTagline('请上传正面清晰角色图并设置人设');
    setDraftAvatarId('');
    setDraftAvatarUri('');
    setDraftVoice(resolveValidVoice('', channel.voiceProvider));
    setDraftPersona('你是一位专业亲切的品牌直播间主播，回复控制在 30~50 字，生动自然地解答观众提问。');
    setDraftGreeting('欢迎来到直播间！想看哪款商品直接打在公屏上哦！');
    setDraftActionLibId('');
    setDraftKbId('');
    setDraftLocalKbText('');
  };

  const loadKbDocs = (kbId: string) =>
    run(async () => {
      setSelectedKbId(kbId);
      const res = await getClient().listKnowledgeDocuments(kbId);
      setKbDocs(res.items ?? []);
    });

  const filteredVoices = OFFICIAL_VOICES.filter((v) => {
    if (voiceFilterProvider !== 'all' && v.provider !== voiceFilterProvider) return false;
    if (voiceFilterGender !== 'all' && v.gender !== voiceFilterGender) return false;
    return true;
  });

  return (
    <div className="workspace-page">
      {/* 顶部清晰导航 */}
      <div className="page-header-row">
        <div>
          <h2 className="page-title">角色与资产中心</h2>
          <p className="page-sub">
            当前目标直播间：<strong>{channel.name}</strong> · 在这里配好「角色图 + 音色 + 人设 + 知识库」，点击「套用到直播间」即可开播。
          </p>
        </div>
        <div className="row gap-8">
          <button className="btn btn-primary btn-sm" onClick={props.onRefreshAll} disabled={busy}>
            同步 Vidu 云端资产
          </button>
        </div>
      </div>

      {/* 4 大一级直观标签 */}
      <div className="tabs-row" style={{ marginBottom: 14 }}>
        <button
          className={`tab-btn ${activeTab === 'profiles' ? 'active' : ''}`}
          onClick={() => setActiveTab('profiles')}
        >
          1. 角色方案库（{profiles.length}）
        </button>
        <button
          className={`tab-btn ${activeTab === 'knowledge' ? 'active' : ''}`}
          onClick={() => setActiveTab('knowledge')}
        >
          2. 知识库与商品话术（云端 {props.knowledgeBases.length}）
        </button>
        <button
          className={`tab-btn ${activeTab === 'voices' ? 'active' : ''}`}
          onClick={() => setActiveTab('voices')}
        >
          3. 官方音色试听 & 克隆
        </button>
        <button
          className={`tab-btn ${activeTab === 'cloud' ? 'active' : ''}`}
          onClick={() => setActiveTab('cloud')}
        >
          4. Vidu 云端形象 / 动作库 / 记忆
        </button>
      </div>

      {/* ==================== TAB 1: 角色方案库 ==================== */}
      {activeTab === 'profiles' && (
        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 14, alignItems: 'start' }}>
          {/* 左列：角色方案列表 */}
          <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="row between center">
              <div className="card-title" style={{ marginBottom: 0 }}>角色方案列表</div>
              <span className="pill-tag">自定义 {customProfiles.length} 个 · 不限</span>
            </div>
            <button className="btn btn-primary btn-sm w-full" onClick={handleCreateBlankProfile}>
              + 新建自定义角色
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 560, overflowY: 'auto' }}>
              {profiles.map((p) => {
                const isSelected = p.id === selectedProfileId;
                const isAppliedToLive = channel.activeProfileId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`asset-row ${isSelected ? 'active-row' : ''}`}
                    style={{
                      cursor: 'pointer',
                      borderColor: isSelected ? 'var(--primary)' : isAppliedToLive ? 'var(--ok)' : undefined,
                      background: isSelected ? 'rgba(59,130,246,0.12)' : undefined,
                      padding: 10,
                    }}
                    onClick={() => loadProfileIntoEditor(p)}
                  >
                    <div className="row gap-8" style={{ alignItems: 'center', width: '100%' }}>
                      <div
                        style={{
                          width: 44,
                          height: 58,
                          borderRadius: 6,
                          overflow: 'hidden',
                          background: '#0f172a',
                          border: '1px solid rgba(148,163,184,0.2)',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          color: 'var(--text-muted)',
                        }}
                      >
                        {p.avatarImageUri ? (
                          <img src={p.avatarImageUri} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          '无图'
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="row gap-4 center" style={{ flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 12.5 }}>{p.name}</strong>
                          {p.builtIn && <span className="badge-ok">官方内置</span>}
                          {isAppliedToLive && <span className="badge-ok" style={{ background: 'rgba(59,130,246,0.2)', color: '#93c5fd' }}>直播中调用</span>}
                        </div>
                        <div className="tiny-hint" style={{ marginTop: 2 }}>
                          音色：{getVoiceDisplayName(p.voice)}
                          {p.knowledgeBaseId ? ' · 已绑云端知识库' : p.knowledgeFaq?.length ? ` · 含${p.knowledgeFaq.length}条话术` : ''}
                        </div>
                      </div>
                      <div className="row gap-4" style={{ flexShrink: 0 }}>
                        <button
                          className="btn btn-xs btn-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onApplyProfileToChannel(p);
                          }}
                        >
                          套用
                        </button>
                        {!p.builtIn && (
                          <button
                            className="btn btn-danger btn-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onDeleteProfile(p.id);
                            }}
                          >
                            删
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 中列：一页式角色建档（显眼本地上传角色图 + 音色试听 + 知识库绑定） */}
          <div className="panel-card">
            <div className="row between center" style={{ marginBottom: 10 }}>
              <div className="card-title" style={{ marginBottom: 0 }}>
                角色配置（形象图 · 音色 · 人设 · 知识库）
              </div>
              <span className="tiny-hint">
                {selectedProfile?.builtIn ? '编辑官方预设将另存为自定义角色' : '保存后自动同步资产库'}
              </span>
            </div>

            {/* 角色图上传 + 实时预览核心区 */}
            <div
              style={{
                display: 'flex',
                gap: 14,
                padding: 12,
                borderRadius: 10,
                background: 'rgba(15,23,42,0.65)',
                border: '1px solid rgba(59,130,246,0.25)',
                marginBottom: 12,
              }}
            >
              <div
                onClick={() => {
                  if (draftAvatarUri) {
                    setLightboxFullSize(false);
                    setLightboxImg({ src: draftAvatarUri, title: draftName || '角色定妆照预览' });
                  }
                }}
                title={draftAvatarUri ? '点击放大查看高清定妆照' : undefined}
                style={{
                  position: 'relative',
                  width: 96,
                  height: 128,
                  borderRadius: 8,
                  overflow: 'hidden',
                  background: '#020617',
                  border: '1px dashed rgba(148,163,184,0.35)',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  cursor: draftAvatarUri ? 'zoom-in' : 'default',
                }}
              >
                {draftAvatarUri ? (
                  <>
                    <img src={draftAvatarUri} alt="角色预览" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <span
                      style={{
                        position: 'absolute',
                        right: 4,
                        bottom: 4,
                        background: 'rgba(2, 6, 23, 0.78)',
                        color: '#e2e8f0',
                        fontSize: 10,
                        padding: '1px 5px',
                        borderRadius: 4,
                        border: '1px solid rgba(148,163,184,0.3)',
                        pointerEvents: 'none',
                      }}
                    >
                      🔍 放大
                    </span>
                  </>
                ) : (
                  <span style={{ padding: 6 }}>未上传角色图</span>
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="row gap-8 center" style={{ flexWrap: 'wrap' }}>
                  <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                    📁 上传本地角色图 (PNG/JPG/WEBP)
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => void handleUploadLocalAvatarForProfile(e)}
                    />
                  </label>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={busy || !draftAvatarUri}
                    onClick={handleUploadDraftAvatarToViduCloud}
                    title="将当前图片上传为 Vidu 官方云端形象资产，方便多频道复用和直播中热切换形象"
                  >
                    ☁️ 同步到 Vidu 云端形象
                  </button>
                  {draftAvatarUri && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setLightboxFullSize(false);
                        setLightboxImg({ src: draftAvatarUri, title: draftName || '角色定妆照预览' });
                      }}
                      title="放大查看高清定妆照"
                    >
                      🔍 放大查看
                    </button>
                  )}
                </div>
                <div className="tiny-hint">
                  支持直接选本地单人正面照（自动转 Vidu S3 官方支持的 base64 格式，无需图床），也可粘贴公网图片 URL 或选下方已同步的云端形象。
                </div>
                <div className="form-grid-2">
                  <input
                    className="input"
                    value={draftAvatarUri.startsWith('data:') ? '（已加载本地图片，可直接开播）' : draftAvatarUri}
                    onChange={(e) => setDraftAvatarUri(e.target.value)}
                    placeholder="或粘贴公网角色图 URL (https://...)"
                  />
                  <select className="input" value={draftAvatarId} onChange={(e) => setDraftAvatarId(e.target.value)}>
                    <option value="">使用左侧上传/直传的角色图</option>
                    {props.assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        云端形象：{a.name} ({a.id.slice(0, 8)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="field-label">角色名称</label>
                <input className="input" value={draftName} onChange={(e) => setDraftName(e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">适用场景备注</label>
                <input className="input" value={draftTagline} onChange={(e) => setDraftTagline(e.target.value)} />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="field-label">实时语音模型</label>
                <select
                  className="input"
                  value={channel.voiceProvider}
                  onChange={(e) => {
                    const nextProv = e.target.value as 'qwen_omni' | 'doubao';
                    props.onUpdateChannel(channel.id, { voiceProvider: nextProv });
                    setDraftVoice((prev) => resolveValidVoice(prev, nextProv));
                  }}
                >
                  <option value="qwen_omni">qwen_omni（全功能推荐）</option>
                  <option value="doubao">doubao（支持精准原文播报 text_tts）</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">主播音色</label>
                <div className="row gap-6">
                  <select
                    className="input"
                    style={{ flex: 1 }}
                    value={draftVoice}
                    onChange={(e) => setDraftVoice(e.target.value)}
                  >
                    {providerVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        [{v.gender === 'female' ? '女声' : '男声'}] {v.name} ({v.id}) · {v.style.slice(0, 14)}
                      </option>
                    ))}
                    {props.voices
                      .filter((id) => !providerVoices.some((v) => v.id === id))
                      .map((v) => (
                        <option key={v} value={v}>
                          自定义/克隆音色：{v}
                        </option>
                      ))}
                  </select>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setActiveTab('voices')}
                  >
                    选音色
                  </button>
                </div>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="field-label">绑定云端知识库（可选）</label>
                <div className="row gap-6">
                  <select
                    className="input"
                    style={{ flex: 1 }}
                    value={draftKbId}
                    onChange={(e) => setDraftKbId(e.target.value)}
                  >
                    <option value="">不绑定云端知识库</option>
                    {props.knowledgeBases.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name || k.id}
                      </option>
                    ))}
                  </select>
                  <button className="btn btn-ghost btn-sm" onClick={() => setActiveTab('knowledge')}>
                    去上传文档
                  </button>
                </div>
              </div>
            </div>

            <div className="field">
              <label className="field-label">绑定动作库（可选）</label>
              <select className="input" value={draftActionLibId} onChange={(e) => setDraftActionLibId(e.target.value)}>
                <option value="">使用 Vidu 默认自然动作</option>
                {props.actionLibraries.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label">人物设定与口播风格（数字人怎么说话、性格是什么）</label>
              <textarea
                className="textarea"
                rows={4}
                value={draftPersona}
                onChange={(e) => setDraftPersona(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label">
                本地商品话术 / FAQ（可选，支持直接粘贴或去「知识库」导入 TXT/MD，开播自动生效）
              </label>
              <textarea
                className="textarea"
                rows={2}
                value={draftLocalKbText}
                onChange={(e) => setDraftLocalKbText(e.target.value)}
                placeholder="例如：Q: 什么时候发货？ A: 48小时内发出，送运费险支持7天无理由。"
              />
            </div>

            <div className="row gap-8" style={{ marginTop: 10 }}>
              <button className="btn btn-ghost" onClick={() => handleSaveCurrentProfile(false)}>
                仅保存到资产库
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => handleSaveCurrentProfile(true)}>
                保存并立即套用到「{channel.name}」
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: 统一知识库中心 ==================== */}
      {activeTab === 'knowledge' && (
        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 14 }}>
          {/* 左侧：统一知识库列表 */}
          <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="card-title" style={{ marginBottom: 0 }}>选择或新建知识库</div>
            <div
              className="asset-row"
              style={{
                cursor: 'pointer',
                padding: 10,
                borderColor: kbPanelSelection === 'local' ? 'var(--primary)' : undefined,
                background: kbPanelSelection === 'local' ? 'rgba(59,130,246,0.12)' : undefined,
              }}
              onClick={() => setKbPanelSelection('local')}
            >
              <div>
                <div className="row gap-6 center">
                  <strong>📌 直播间快捷话术库</strong>
                  <span className="badge-ok">免服务器</span>
                </div>
                <div className="tiny-hint" style={{ marginTop: 2 }}>
                  支持本地导入 .txt / .md 或直接粘贴（当前 {draftLocalKbText.trim().length} 字）
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid rgba(148,163,184,0.14)', paddingTop: 10 }}>
              <div className="tiny-hint" style={{ marginBottom: 6 }}>Vidu 官方云端知识库（支持 PDF/Word 150MB）</div>
              <div className="row gap-6" style={{ marginBottom: 8 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  value={newKbName}
                  onChange={(e) => setNewKbName(e.target.value)}
                  placeholder="新知识库名称..."
                />
                <button
                  className="btn btn-primary btn-xs"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (!newKbName.trim()) throw new Error('请输入知识库名称');
                      const res = await getClient().createKnowledgeBase(newKbName.trim());
                      setNewKbName('');
                      setKbPanelSelection(res.id);
                      setSelectedKbId(res.id);
                      props.onRefreshAll();
                      props.onNotify('success', `云端知识库创建成功：${res.name || res.id}`);
                    })
                  }
                >
                  + 新建
                </button>
              </div>

              <div className="asset-list" style={{ maxHeight: 360 }}>
                {props.knowledgeBases.length === 0 ? (
                  <div className="empty-inline">暂无云端库，可点右上角同步或在上方新建。</div>
                ) : (
                  props.knowledgeBases.map((kb) => {
                    const isSelected = kbPanelSelection === kb.id;
                    const isBound = channel.knowledgeBaseId === kb.id;
                    return (
                      <div
                        key={kb.id}
                        className="asset-row"
                        style={{
                          cursor: 'pointer',
                          padding: 9,
                          borderColor: isSelected ? 'var(--primary)' : isBound ? 'var(--ok)' : undefined,
                          background: isSelected ? 'rgba(59,130,246,0.12)' : undefined,
                        }}
                        onClick={() => {
                          setKbPanelSelection(kb.id);
                          loadKbDocs(kb.id);
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="row gap-4 center">
                            <strong style={{ fontSize: 12.5 }}>{kb.name || kb.id}</strong>
                            {isBound && <span className="badge-ok">已绑定</span>}
                          </div>
                          <div className="tiny-hint">{kb.id.slice(0, 18)}...</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* 右侧：专注编辑当前选中的知识库 */}
          {kbPanelSelection === 'local' ? (
            <div className="panel-card">
              <div className="row between center" style={{ marginBottom: 8 }}>
                <div>
                  <div className="card-title" style={{ marginBottom: 2 }}>
                    📌 直播间快捷话术库（开播自动生效 · 无需公网链接）
                  </div>
                  <div className="tiny-hint">
                    直接上传电脑里的 <strong>.txt / .md / .csv</strong> 商品卖点/尺码表，或在下方粘贴文字。开播时自动融合进「{channel.name}」的知识上下文。
                  </div>
                </div>
              </div>
              <div className="row gap-8" style={{ marginBottom: 10 }}>
                <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                  📁 导入本地文档 (.txt / .md)
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.json"
                    hidden
                    onChange={(e) => void handleUploadLocalTextKnowledge(e)}
                  />
                </label>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    props.onUpdateChannel(channel.id, { localKnowledgeText: draftLocalKbText });
                    props.onNotify('success', `已将话术知识保存并绑定到「${channel.name}」！`);
                  }}
                >
                  保存并应用到当前直播间
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setDraftLocalKbText('');
                    props.onUpdateChannel(channel.id, { localKnowledgeText: '' });
                  }}
                >
                  清空
                </button>
              </div>
              <textarea
                className="textarea"
                rows={12}
                value={draftLocalKbText}
                onChange={(e) => setDraftLocalKbText(e.target.value)}
                placeholder={'示例：\n【1号链接】法式收腰连衣裙，199元，S码85-100斤、M码100-115斤、L码115-130斤。\n【发货售后】现货48小时内发出，送运费险，支持7天无理由退换货。'}
              />
              <div className="tiny-hint" style={{ marginTop: 10 }}>
                提示：本地快捷话术库自动保存在本机，开播时会自动注入到数字人人设中，无需任何外部服务器。
              </div>
            </div>
          ) : (
            <div className="panel-card">
              {(() => {
                const activeKb = props.knowledgeBases.find((k) => k.id === kbPanelSelection);
                const isBound = channel.knowledgeBaseId === kbPanelSelection;
                return (
                  <>
                    <div className="row between center" style={{ marginBottom: 10 }}>
                      <div>
                        <div className="card-title" style={{ marginBottom: 2 }}>
                          ☁️ {activeKb?.name || kbPanelSelection}
                        </div>
                        <div className="tiny-hint">
                          Vidu 官方云端 RAG 知识库（ID: {kbPanelSelection}）· 支持最大 150MB 的 PDF/DOCX/XLSX/TXT
                        </div>
                      </div>
                      <div className="row gap-6">
                        <button
                          className={`btn btn-sm ${isBound ? 'btn-secondary' : 'btn-primary'}`}
                          onClick={() => {
                            props.onUpdateChannel(channel.id, {
                              knowledgeBaseId: isBound ? '' : kbPanelSelection,
                            });
                            setDraftKbId(isBound ? '' : kbPanelSelection);
                            props.onNotify(
                              'success',
                              isBound
                                ? `已取消绑定云端知识库`
                                : `已将「${activeKb?.name || kbPanelSelection}」绑定到「${channel.name}」`
                            );
                          }}
                        >
                          {isBound ? '✓ 已绑定到直播间（点击解绑）' : '绑定到当前直播间'}
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() =>
                            run(async () => {
                              await getClient().deleteKnowledgeBase(kbPanelSelection);
                              setKbPanelSelection('local');
                              props.onRefreshAll();
                              props.onNotify('info', '已删除云端知识库');
                            })
                          }
                        >
                          删除库
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        background: 'rgba(15,23,42,0.55)',
                        border: '1px solid rgba(148,163,184,0.14)',
                        marginBottom: 12,
                      }}
                    >
                      <div className="field-label" style={{ marginBottom: 6 }}>
                        添加新文档到此云端知识库（需公网可访问 URL，如 OSS/COS/网站直链）
                      </div>
                      <div className="form-grid-2">
                        <input
                          className="input"
                          value={docUrl}
                          onChange={(e) => setDocUrl(e.target.value)}
                          placeholder="https://... (PDF / DOCX / TXT / MD)"
                        />
                        <input
                          className="input"
                          value={docName}
                          onChange={(e) => setDocName(e.target.value)}
                          placeholder="文档显示名（如：春季尺码表.pdf）"
                        />
                      </div>
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ marginTop: 8 }}
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            if (!docUrl.trim()) throw new Error('请输入文档公网地址');
                            await getClient().addKnowledgeDocument(
                              kbPanelSelection,
                              docUrl.trim(),
                              docName.trim() || undefined
                            );
                            setDocUrl('');
                            setDocName('');
                            await loadKbDocs(kbPanelSelection);
                            props.onNotify('success', '文档已同步入库，开播即可检索！');
                          })
                        }
                      >
                        导入文档
                      </button>
                    </div>

                    <div className="field-label" style={{ marginBottom: 6 }}>
                      已入库文档列表 ({kbDocs.length})
                    </div>
                    <div className="asset-list" style={{ maxHeight: 260 }}>
                      {kbDocs.length === 0 ? (
                        <div className="empty-inline">当前知识库还没有文档，请在上方导入。</div>
                      ) : (
                        kbDocs.map((d) => (
                          <div key={d.id} className="asset-row">
                            <div>
                              <strong>{d.name || d.id}</strong>
                              <div className="tiny-hint">状态：{d.status || '已入库'}</div>
                            </div>
                            <button
                              className="btn btn-danger btn-xs"
                              onClick={() =>
                                run(async () => {
                                  await getClient().deleteKnowledgeDocument(kbPanelSelection, d.id);
                                  await loadKbDocs(kbPanelSelection);
                                })
                              }
                            >
                              删除
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: 官方音色库 & 克隆 ==================== */}
      {activeTab === 'voices' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel-card">
            <div className="row between center" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div className="card-title" style={{ marginBottom: 2 }}>Vidu S3 官方公共音色目录</div>
                <div className="tiny-hint">
                  点击「🔊 云端试听」将通过 Vidu S3 官方纯语音接口（<code>call_mode: audio</code>）实时播放 100% 真实云端音色，约 8 秒自动挂断防扣费（约 ¥0.20/次）。当前直播间音色：
                  <strong> {getVoiceDisplayName(channel.voice)}</strong>
                </div>
              </div>
              <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
                <button
                  className={`btn btn-xs ${voiceFilterGender === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setVoiceFilterGender('all')}
                >
                  全部性别
                </button>
                <button
                  className={`btn btn-xs ${voiceFilterGender === 'female' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setVoiceFilterGender('female')}
                >
                  👩 女声
                </button>
                <button
                  className={`btn btn-xs ${voiceFilterGender === 'male' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setVoiceFilterGender('male')}
                >
                  👨 男声
                </button>
                <span style={{ opacity: 0.3 }}>|</span>
                <button
                  className={`btn btn-xs ${voiceFilterProvider === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setVoiceFilterProvider('all')}
                >
                  全部模型
                </button>
                <button
                  className={`btn btn-xs ${voiceFilterProvider === 'qwen_omni' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setVoiceFilterProvider('qwen_omni')}
                >
                  qwen_omni
                </button>
                <button
                  className={`btn btn-xs ${voiceFilterProvider === 'doubao' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setVoiceFilterProvider('doubao')}
                >
                  doubao
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
                gap: 10,
                maxHeight: 360,
                overflowY: 'auto',
              }}
            >
              {filteredVoices.map((v) => {
                const isCurrent = channel.voice === v.id;
                return (
                  <div
                    key={`${v.provider}-${v.id}`}
                    className="asset-row"
                    style={{
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      gap: 6,
                      padding: 10,
                      borderColor: isCurrent ? 'var(--ok)' : undefined,
                    }}
                  >
                    <div className="row between center">
                      <div className="row gap-6 center">
                        <strong>{v.name}</strong>
                        <span
                          className="pill-tag"
                          style={{
                            color: v.gender === 'female' ? '#f9a8d4' : '#93c5fd',
                            borderColor: v.gender === 'female' ? 'rgba(244,114,182,0.35)' : 'rgba(59,130,246,0.35)',
                          }}
                        >
                          {v.gender === 'female' ? '👩 女声' : '👨 男声'}
                        </span>
                        {isCurrent && <span className="badge-ok">当前使用</span>}
                      </div>
                      <span className="tiny-hint">{v.provider}</span>
                    </div>
                    <div className="tiny-hint">
                      {v.style} · {v.accent}
                    </div>
                    <div className="row between center gap-6" style={{ marginTop: 4 }}>
                      <code
                        style={{
                          fontSize: 11,
                          opacity: 0.7,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          minWidth: 0,
                          flex: 1,
                        }}
                        title={v.id}
                      >
                        {v.id}
                      </code>
                      <div className="row gap-6" style={{ flexShrink: 0 }}>
                        <button
                          className={`btn btn-xs ${auditioningVoiceId === v.id ? 'btn-danger' : 'btn-secondary'}`}
                          onClick={() => void handleCloudAudition(v)}
                          title="通过 Vidu S3 纯语音模式播放 100% 官方真实云端原声，约 8 秒自动挂断"
                        >
                          {auditioningVoiceId === v.id ? '⏹ 停止试听' : '🔊 云端试听'}
                        </button>
                        <button
                          className="btn btn-primary btn-xs"
                          onClick={() => {
                            props.onUpdateChannel(channel.id, {
                              voice: v.id,
                              voiceProvider: v.provider,
                            });
                            setDraftVoice(v.id);
                            props.onNotify(
                              'success',
                              `已将「${channel.name}」的音色切换为 ${v.name} (${v.gender === 'female' ? '女声' : '男声'} · ${v.provider})`
                            );
                          }}
                        >
                          设为当前音色
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 声音克隆（支持直接上传本地音频并播放真实原声！） */}
          <div className="panel-card">
            <div className="row between center" style={{ marginBottom: 6 }}>
              <div className="card-title" style={{ marginBottom: 0 }}>
                克隆自己的专属声音（支持直接上传本地 WAV / MP3 / M4A）
              </div>
              <span className="tiny-hint">{OFFICIAL_PRICING_NOTES.voiceClone}</span>
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label className="field-label">自定义音色 ID（1~16 位英文/数字/下划线）</label>
                <input
                  className="input"
                  value={cloneVoiceName}
                  onChange={(e) => setCloneVoiceName(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16))}
                  placeholder="例如：my_voice_01"
                  maxLength={16}
                />
              </div>
              <div className="field">
                <label className="field-label">参考音频（建议 10~20 秒清晰人声）</label>
                <div className="row gap-6">
                  <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer', flexShrink: 0 }}>
                    📁 上传本地音频
                    <input
                      type="file"
                      accept="audio/wav,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.wav,.mp3,.m4a"
                      hidden
                      onChange={(e) => void handleCloneAudioFile(e)}
                    />
                  </label>
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    value={cloneAudioUrl.startsWith('data:') ? '（已加载本地音频，可在下方试听原声）' : cloneAudioUrl}
                    onChange={(e) => setCloneAudioUrl(e.target.value)}
                    placeholder="或粘贴音频公网 URL"
                  />
                </div>
              </div>
            </div>
            <div className="form-grid-2" style={{ marginTop: 8 }}>
              <div className="field">
                <label className="field-label">克隆绑定语音模型（需与开播语音模型一致）</label>
                <select
                  className="input"
                  value={cloneVoiceProvider}
                  onChange={(e) => setCloneVoiceProvider(e.target.value as 'qwen_omni' | 'doubao')}
                >
                  <option value="qwen_omni">qwen_omni（国内/海外通用推荐）</option>
                  <option value="doubao">doubao（仅国内站支持克隆）</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">音频语种 / 方言</label>
                <select
                  className="input"
                  value={cloneVoiceLang}
                  onChange={(e) => setCloneVoiceLang(e.target.value)}
                >
                  <option value="zh">中文普通话 (zh)</option>
                  <option value="en">英文 (en)</option>
                  <option value="ja">日语 (ja)</option>
                  <option value="ko">韩语 (ko)</option>
                  <option value="Sichuan">四川话 (Sichuan)</option>
                  <option value="Dongbei">东北话 (Dongbei)</option>
                  <option value="Henan">河南话 (Henan)</option>
                  <option value="Changsha">长沙话 (Changsha)</option>
                  <option value="Tianjin">天津话 (Tianjin)</option>
                </select>
              </div>
            </div>
            {cloneAudioUrl && (
              <div style={{ marginTop: 8 }}>
                <audio controls src={cloneAudioUrl} style={{ width: '100%', height: 34 }} />
              </div>
            )}
            <div className="row gap-8" style={{ marginTop: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                value={cloneText}
                onChange={(e) => setCloneText(e.target.value)}
                placeholder="（可选）音频对应的文字内容，填写后克隆还原度更高"
              />
              <button
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const cleanName = cloneVoiceName.trim();
                    if (!/^[a-zA-Z0-9_]{1,16}$/.test(cleanName)) {
                      throw new Error('音色 ID 必须为 1~16 位英文字母、数字或下划线（如 my_voice_01）');
                    }
                    if (!cloneAudioUrl.trim()) {
                      throw new Error('请上传本地参考音频或粘贴音频公网 URL');
                    }
                    if (channel.region === 'global' && cloneVoiceProvider === 'doubao') {
                      throw new Error('海外站暂不支持 doubao 声音克隆，请切换为 qwen_omni');
                    }
                    const res = await getClient().cloneVoice({
                      voice: cleanName,
                      audio_url: cloneAudioUrl.trim(),
                      provider: cloneVoiceProvider,
                      language: cloneVoiceLang,
                      text: cloneText.trim() || undefined,
                    });
                    props.onUpdateChannel(channel.id, { voiceProvider: cloneVoiceProvider });
                    props.onRefreshAll();
                    props.onNotify('success', `声音克隆成功！音色 ID: ${res.voice}（已自动刷新音色列表）`);
                  })
                }
              >
                开始克隆音色
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: Vidu 云端形象 / 动作库 / 记忆 ==================== */}
      {activeTab === 'cloud' && (
        <div>
          <div className="tabs-row" style={{ marginBottom: 12 }}>
            <button
              className={`tab-btn ${cloudSubTab === 'avatars' ? 'active' : ''}`}
              onClick={() => setCloudSubTab('avatars')}
            >
              云端形象库 ({props.assets.length})
            </button>
            <button
              className={`tab-btn ${cloudSubTab === 'actions' ? 'active' : ''}`}
              onClick={() => setCloudSubTab('actions')}
            >
              动作库 ({props.actionLibraries.length})
            </button>
            <button
              className={`tab-btn ${cloudSubTab === 'memories' ? 'active' : ''}`}
              onClick={() => setCloudSubTab('memories')}
            >
              用户长期记忆
            </button>
          </div>

          {cloudSubTab === 'avatars' && (
            <div className="grid-2">
              <div className="panel-card">
                <div className="card-title">上传新形象到 Vidu 云端</div>
                <div className="field">
                  <label className="field-label">形象名称</label>
                  <input className="input" value={newAvatarName} onChange={(e) => setNewAvatarName(e.target.value)} placeholder="如：女装主播-白裙" />
                </div>
                <div className="field">
                  <label className="field-label">选择本地角色图或填 URL</label>
                  <div className="row gap-8">
                    <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer', flexShrink: 0 }}>
                      📁 本地选图
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          try {
                            setNewAvatarUri(await readFileAsDataUrl(f, 15));
                            if (!newAvatarName.trim()) setNewAvatarName(f.name.replace(/\.[^.]+$/, ''));
                          } catch (err) {
                            props.onNotify('error', String(err));
                          }
                        }}
                      />
                    </label>
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      value={newAvatarUri.startsWith('data:') ? '（已选本地图片）' : newAvatarUri}
                      onChange={(e) => setNewAvatarUri(e.target.value)}
                      placeholder="https://..."
                    />
                  </div>
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (!newAvatarName.trim() || !newAvatarUri.trim()) throw new Error('请填写形象名称并选择图片');
                      await getClient().createAvatarAsset(newAvatarUri.trim(), newAvatarName.trim());
                      setNewAvatarName('');
                      setNewAvatarUri('');
                      props.onRefreshAll();
                      props.onNotify('success', '云端形象创建成功');
                    })
                  }
                >
                  上传到 Vidu 云端形象库
                </button>
              </div>

              <div className="panel-card">
                <div className="card-title">已同步的云端形象 ({props.assets.length})</div>
                <div className="asset-list">
                  {props.assets.length === 0 ? (
                    <div className="empty-inline">暂无云端形象，可从左侧上传或点右上角同步。</div>
                  ) : (
                    props.assets.map((a) => (
                      <div key={a.id} className="asset-row">
                        <div>
                          <strong>{a.name}</strong>
                          <div className="tiny-hint">{a.id} · {a.status || 'active'}</div>
                        </div>
                        <div className="row gap-6">
                          <button
                            className="btn btn-primary btn-xs"
                            onClick={() => {
                              props.onUpdateChannel(channel.id, { avatarId: a.id, avatarImageUri: a.image_uri || channel.avatarImageUri });
                              props.onNotify('success', `已将「${channel.name}」绑定到云端形象：${a.name}`);
                            }}
                          >
                            绑定直播间
                          </button>
                          <button
                            className="btn btn-danger btn-xs"
                            onClick={() =>
                              run(async () => {
                                await getClient().deleteAvatarAsset(a.id);
                                props.onRefreshAll();
                              })
                            }
                          >
                            删除
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {cloudSubTab === 'actions' && (
            <div className="grid-2">
              <div className="panel-card">
                <div className="card-title">动作库管理</div>
                <div className="field">
                  <label className="field-label">动作库名称</label>
                  <input className="input" value={newLibName} onChange={(e) => setNewLibName(e.target.value)} placeholder="如：带货标准手势库" />
                </div>
                <div className="field">
                  <label className="field-label">说明</label>
                  <input className="input" value={newLibDesc} onChange={(e) => setNewLibDesc(e.target.value)} placeholder="描述动作风格" />
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (!newLibName.trim()) throw new Error('请填写动作库名称');
                      await getClient().createActionLibrary(newLibName.trim(), newLibDesc.trim());
                      setNewLibName('');
                      setNewLibDesc('');
                      props.onRefreshAll();
                      props.onNotify('success', '动作库已创建');
                    })
                  }
                >
                  新建动作库
                </button>
                <div className="asset-list" style={{ marginTop: 12 }}>
                  {props.actionLibraries.map((lib) => (
                    <div key={lib.id} className="asset-row">
                      <div>
                        <strong>{lib.name}</strong>
                        <div className="tiny-hint">{lib.id}</div>
                      </div>
                      <div className="row gap-6">
                        <button
                          className="btn btn-primary btn-xs"
                          onClick={() => {
                            props.onUpdateChannel(channel.id, { actionLibraryId: lib.id });
                            props.onNotify('success', `已绑定动作库：${lib.name}`);
                          }}
                        >
                          绑定直播间
                        </button>
                        <button
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            run(async () => {
                              setSelectedLibId(lib.id);
                              const res = await getClient().listActions(lib.id);
                              setActions(res.items ?? []);
                            })
                          }
                        >
                          查看动作
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel-card">
                <div className="card-title">动作项管理 {selectedLibId ? `(${selectedLibId.slice(0, 10)})` : ''}</div>
                <div className="form-grid-2">
                  <input className="input" value={actName} onChange={(e) => setActName(e.target.value)} placeholder="动作名称（如：比心感谢）" />
                  <select className="input" value={actType} onChange={(e) => setActType(e.target.value as ActionType)}>
                    <option value="composite_poses">组合姿势</option>
                    <option value="facial_expressions">面部表情</option>
                    <option value="head_movements">头部动作</option>
                    <option value="hand_gestures">手部手势</option>
                  </select>
                </div>
                <input className="input" style={{ marginTop: 8 }} value={actTrigger} onChange={(e) => setActTrigger(e.target.value)} placeholder="触发条件（如：观众送出礼物时）" />
                <textarea className="textarea" rows={2} style={{ marginTop: 8 }} value={actDesc} onChange={(e) => setActDesc(e.target.value)} placeholder="动作视觉描述（如：微笑举起双手比心）" />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 8 }}
                  disabled={busy || !selectedLibId}
                  onClick={() =>
                    run(async () => {
                      await getClient().createAction(selectedLibId, {
                        name: actName,
                        action_type: actType,
                        trigger: actTrigger,
                        description: actDesc,
                      });
                      const res = await getClient().listActions(selectedLibId);
                      setActions(res.items ?? []);
                      setActName('');
                      setActTrigger('');
                      setActDesc('');
                      props.onNotify('success', '动作项已添加');
                    })
                  }
                >
                  添加动作项
                </button>
                <div className="asset-list" style={{ marginTop: 10 }}>
                  {actions.map((a) => (
                    <div key={a.id} className="asset-row">
                      <div>
                        <strong>{a.name}</strong> ({a.action_type || 'custom'})
                        <div className="tiny-hint">{a.trigger || '自动'} → {a.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {cloudSubTab === 'memories' && (
            <div className="panel-card">
              <div className="card-title">老粉 / 客户长期记忆</div>
              <div className="row gap-8" style={{ marginBottom: 10 }}>
                <input className="input" style={{ width: 200 }} value={memUserId} onChange={(e) => setMemUserId(e.target.value)} placeholder="用户 ID" />
                <input className="input" style={{ flex: 1 }} value={memUserText} onChange={(e) => setMemUserText(e.target.value)} placeholder="写入记忆内容（如：老粉喜欢浅色风衣、身高165穿M码）" />
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await getClient().createMemory({
                        user_id: memUserId,
                        messages: [{ role: 'user', content: memUserText }],
                      });
                      setMemUserText('');
                      props.onNotify('success', '长期记忆已写入');
                    })
                  }
                >
                  写入记忆
                </button>
              </div>
              <div className="row gap-8">
                <input className="input" style={{ flex: 1 }} value={memQuery} onChange={(e) => setMemQuery(e.target.value)} placeholder="检索记忆关键词" />
                <button
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const res = await getClient().searchMemories({ user_id: memUserId, query: memQuery || '偏好', limit: 10 });
                      setMemories(res.results ?? []);
                    })
                  }
                >
                  检索
                </button>
              </div>
              <div className="asset-list" style={{ marginTop: 10 }}>
                {memories.map((m) => (
                  <div key={m.id} className="asset-row">
                    <div>{m.memory}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 23, 0.86)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              width: 'min(92vw, 960px)',
              marginBottom: 12,
            }}
          >
            <strong style={{ color: '#f8fafc', fontSize: 14 }}>{lightboxImg.title}</strong>
            <div className="row gap-8">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setLightboxFullSize((v) => !v)}
              >
                {lightboxFullSize ? '适应窗口' : '1:1 原图尺寸'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setLightboxImg(null)}
              >
                关闭 (ESC)
              </button>
            </div>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '92vw',
              maxHeight: '84vh',
              overflow: 'auto',
              borderRadius: 12,
              border: '1px solid rgba(148,163,184,0.3)',
              background: '#020617',
              boxShadow: '0 24px 64px rgba(0,0,0,0.65)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={lightboxImg.src}
              alt={lightboxImg.title}
              style={
                lightboxFullSize
                  ? { display: 'block', maxWidth: 'none', maxHeight: 'none' }
                  : { display: 'block', maxWidth: '88vw', maxHeight: '82vh', objectFit: 'contain' }
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}