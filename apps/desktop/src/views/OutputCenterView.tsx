import React, { useState } from 'react';
import {
  getDesktopBridge,
  type ObsStatusSnapshot,
  type RtmpPushStatus,
  type VirtualCamStatus,
} from '../services/desktopApi';
import type { LiveChannel, ObsSavedConfig } from '../types/studio';

interface OutputCenterViewProps {
  channels: LiveChannel[];
  vcamStatus: VirtualCamStatus | null;
  obsConfig: ObsSavedConfig;
  obsStatus: ObsStatusSnapshot;
  rtmpStatuses: Record<string, RtmpPushStatus>;
  onToggleVcam: (channel: LiveChannel) => void;
  onRefreshVcam: () => void;
  onUpdateObsConfig: (patch: Partial<ObsSavedConfig>) => void;
  onObsStatusChange: (status: ObsStatusSnapshot) => void;
  onUpdateChannel: (id: string, patch: Partial<LiveChannel>) => void;
  onBindChannelToObs: (channel: LiveChannel) => void;
  onStartRtmp: (channel: LiveChannel) => void;
  onStopRtmp: (channelId: string) => void;
  onNotify: (type: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

export function OutputCenterView(props: OutputCenterViewProps) {
  const bridge = getDesktopBridge();
  const [busy, setBusy] = useState(false);
  const [ffmpegInfo, setFfmpegInfo] = useState<string>('');
  const [obsRtmpServer, setObsRtmpServer] = useState('');
  const [obsRtmpKey, setObsRtmpKey] = useState('');

  const handleObsConnect = async () => {
    if (!bridge) return;
    setBusy(true);
    try {
      const status = await bridge.obsConnect({
        url: props.obsConfig.url,
        password: props.obsConfig.password,
      });
      props.onObsStatusChange(status);
      if (status.connected) {
        props.onNotify('success', `已连接本机 OBS Studio v${status.obsVersion ?? ''}`);
      } else {
        props.onNotify('error', `连接 OBS 失败：${status.error || '请确认 OBS 已开启 WebSocket 服务（工具 → WebSocket 服务器设置）'}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleObsDisconnect = async () => {
    if (!bridge) return;
    const status = await bridge.obsDisconnect();
    props.onObsStatusChange(status);
    props.onNotify('info', '已断开 OBS WebSocket 连接');
  };

  const handleCheckFfmpeg = async () => {
    if (!bridge) return;
    const res = await bridge.checkFfmpeg(props.obsConfig.ffmpegPath);
    if (res.available) {
      setFfmpegInfo(`✓ 已检测到 ${res.version}`);
      props.onNotify('success', `FFmpeg 就绪：${res.version}`);
    } else {
      setFfmpegInfo(`✗ 未检测到 FFmpeg (${res.error})`);
      props.onNotify('warn', '本机未找到 FFmpeg，可安装 FFmpeg 并配置路径，或直接使用左侧 OBS 联动推流');
    }
  };

  return (
    <div className="workspace-page">
      <div className="page-topbar">
        <div>
          <h2>推流与虚拟摄像头输出</h2>
          <p className="muted">
            推荐使用内置虚拟摄像头，免装 OBS 即可直接接入抖音直播伴侣与 TikTok Live Studio；也支持 OBS 联动和 RTMP 直推。
          </p>
        </div>
      </div>

      {/* Primary Recommended Output: Built-in Virtual Camera (No OBS Required) */}
      <div className="card vcam-hero-card" style={{ marginBottom: 16 }}>
        <div className="kv-row">
          <div>
            <div className="inline-group" style={{ gap: 8 }}>
              <span className="pill pill-ok">推荐 · 免装 OBS</span>
              <strong style={{ fontSize: 15 }}>内置虚拟摄像头</strong>
              <span className={`pill ${props.vcamStatus?.active ? 'pill-live' : 'pill-idle'}`}>
                {props.vcamStatus?.active
                  ? `输出中 · ${props.vcamStatus.deviceName} (${props.vcamStatus.framesSent} 帧)`
                  : '待机中'}
              </span>
            </div>
            <div className="muted small" style={{ marginTop: 6 }}>
              开启后，在抖音直播伴侣 / TikTok Live Studio 添加「摄像头」并选择 Vidu S3 Virtual Camera 即可。
            </div>
          </div>
          <div className="inline-group">
            <button
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                if (!bridge) return;
                const res = await bridge.vcamRegisterDriver();
                props.onRefreshVcam();
                props.onNotify(res.ok ? 'success' : 'info', res.message);
              }}
            >
              检测/注册驱动
            </button>
          </div>
        </div>

        <div className="vcam-channels-row">
          {props.channels.map((ch) => {
            const isThisActive = Boolean(props.vcamStatus?.active && props.vcamStatus.channelId === ch.id);
            return (
              <div key={ch.id} className={`vcam-ch-chip ${isThisActive ? 'active' : ''}`}>
                <div>
                  <strong>{ch.name}</strong>
                  <div className="muted small">
                    {ch.aspect === 'portrait' ? '720×1280 竖屏' : '1280×720 横屏'} · {ch.status === 'live' ? '直播中' : '待机'}
                  </div>
                </div>
                <button
                  className={`btn btn-xs ${isThisActive ? 'btn-danger' : 'btn-primary'}`}
                  onClick={() => props.onToggleVcam(ch)}
                >
                  {isThisActive ? '停止虚拟摄像头' : '输出到虚拟摄像头'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="hint" style={{ marginTop: 8 }}>
          三步开播指引：① 在「Avatar 导播台」开启数字人直播 → ② 点击上方「输出到虚拟摄像头」 → ③ 打开抖音直播伴侣 / TikTok Live Studio，添加「摄像头」选择 <code>Vidu S3 Virtual Camera</code>。
        </div>
      </div>

      <div className="two-col-content">
        {/* Left: Native OBS WebSocket v5 Control */}
        <div className="stack">
          <div className="card">
            <div className="kv-row" style={{ marginBottom: 10 }}>
              <div className="card-title" style={{ margin: 0 }}>
                OBS Studio 联动
              </div>
              <span className={`pill ${props.obsStatus.connected ? 'pill-live' : 'pill-idle'}`}>
                {props.obsStatus.connected
                  ? `已连接 OBS ${props.obsStatus.obsVersion ?? ''}`
                  : '未连接'}
              </span>
            </div>
            <div className="hint">
              在 OBS 打开「工具 → WebSocket 服务器设置」勾选启用（默认端口 4455），即可一键同步画面。
            </div>
            <div className="field-grid-2">
              <div className="field">
                <label>OBS 地址</label>
                <input
                  value={props.obsConfig.url}
                  onChange={(e) => props.onUpdateObsConfig({ url: e.target.value })}
                  placeholder="ws://127.0.0.1:4455"
                />
              </div>
              <div className="field">
                <label>连接密码（可选）</label>
                <input
                  type="password"
                  value={props.obsConfig.password}
                  onChange={(e) => props.onUpdateObsConfig({ password: e.target.value })}
                  placeholder="未设密码可留空"
                />
              </div>
            </div>
            <div className="inline-group">
              {props.obsStatus.connected ? (
                <button className="btn btn-danger-outline btn-sm" onClick={() => void handleObsDisconnect()}>
                  断开 OBS
                </button>
              ) : (
                <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void handleObsConnect()}>
                  {busy ? '连接中...' : '一键连接本机 OBS'}
                </button>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-title">一键推送频道画面到 OBS</div>
            <div className="list-table">
              {props.channels.map((ch) => (
                <div key={ch.id} className="list-row">
                  <div>
                    <strong>{ch.name}</strong>
                    <div className="muted small">
                      {ch.aspect === 'portrait' ? '1080×1920 竖屏' : '1920×1080 横屏'} · {ch.status === 'live' ? '直播中' : '待机'}
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary btn-xs"
                    disabled={!props.obsStatus.connected}
                    onClick={() => props.onBindChannelToObs(ch)}
                  >
                    自动建场景并切换
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-title">OBS 推流 / 虚拟摄像头 / 录制遥控台</div>
            <div className="field-grid-2">
              <input
                value={obsRtmpServer}
                onChange={(e) => setObsRtmpServer(e.target.value)}
                placeholder="可选：覆盖 OBS 推流服务器 (rtmp://...)"
              />
              <input
                type="password"
                value={obsRtmpKey}
                onChange={(e) => setObsRtmpKey(e.target.value)}
                placeholder="可选：推流密钥 (Stream Key)"
              />
            </div>
            <div className="field-grid-3" style={{ marginTop: 10 }}>
              <button
                className={`btn btn-sm ${props.obsStatus.virtualCamActive ? 'btn-danger' : 'btn-secondary'}`}
                disabled={!props.obsStatus.connected}
                onClick={async () => {
                  if (!bridge) return;
                  const s = await bridge.obsToggleVirtualCam(!props.obsStatus.virtualCamActive);
                  props.onObsStatusChange(s);
                }}
              >
                {props.obsStatus.virtualCamActive ? '关闭虚拟摄像头' : '开启 OBS 虚拟摄像头'}
              </button>
              <button
                className={`btn btn-sm ${props.obsStatus.streaming ? 'btn-danger' : 'btn-primary'}`}
                disabled={!props.obsStatus.connected}
                onClick={async () => {
                  if (!bridge) return;
                  const s = await bridge.obsToggleStream({
                    start: !props.obsStatus.streaming,
                    rtmpServer: obsRtmpServer || undefined,
                    rtmpKey: obsRtmpKey || undefined,
                  });
                  props.onObsStatusChange(s);
                }}
              >
                {props.obsStatus.streaming ? '停止 OBS 推流' : '启动 OBS 推流'}
              </button>
              <button
                className={`btn btn-sm ${props.obsStatus.recording ? 'btn-danger-outline' : 'btn-ghost'}`}
                disabled={!props.obsStatus.connected}
                onClick={async () => {
                  if (!bridge) return;
                  const s = await bridge.obsToggleRecord(!props.obsStatus.recording);
                  props.onObsStatusChange(s);
                }}
              >
                {props.obsStatus.recording ? '停止录制' : '开始本地录制'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Built-in FFmpeg Direct RTMP Push */}
        <div className="stack">
          <div className="card">
            <div className="card-title">内置 FFmpeg RTMP 直推（无需打开 OBS）</div>
            <div className="hint">
              适用于已有抖音/TikTok/YouTube/B站 RTMP 推流地址与推流码的场景，直接从本软件将频道音视频编码推送至直播平台。
            </div>
            <div className="inline-group">
              <input
                value={props.obsConfig.ffmpegPath}
                onChange={(e) => props.onUpdateObsConfig({ ffmpegPath: e.target.value })}
                placeholder="ffmpeg（默认从系统 PATH 查找，或填 ffmpeg.exe 完整路径）"
              />
              <button className="btn btn-ghost btn-sm" onClick={() => void handleCheckFfmpeg()}>
                检测 FFmpeg
              </button>
            </div>
            {ffmpegInfo && <div className="hint mono" style={{ marginTop: 6 }}>{ffmpegInfo}</div>}
          </div>

          {props.channels.map((ch) => {
            const st = props.rtmpStatuses[ch.id];
            return (
              <div key={ch.id} className="card">
                <div className="kv-row" style={{ marginBottom: 8 }}>
                  <strong>{ch.name}</strong>
                  <span className={`pill ${st?.active ? 'pill-live' : 'pill-idle'}`}>
                    {st?.active ? `直推中 · ${(st.bytesSent / 1024).toFixed(0)} KB` : '未推流'}
                  </span>
                </div>
                <div className="field-grid-2">
                  <input
                    value={ch.rtmpUrl}
                    onChange={(e) => props.onUpdateChannel(ch.id, { rtmpUrl: e.target.value })}
                    placeholder="RTMP 服务器地址 (rtmp://...)"
                  />
                  <input
                    type="password"
                    value={ch.rtmpKey}
                    onChange={(e) => props.onUpdateChannel(ch.id, { rtmpKey: e.target.value })}
                    placeholder="推流密钥 / Stream Key"
                  />
                </div>
                {st?.lastError && <div className="monitor-error" style={{ marginTop: 6 }}>{st.lastError}</div>}
                <div style={{ marginTop: 8 }}>
                  {st?.active ? (
                    <button className="btn btn-danger btn-xs" onClick={() => props.onStopRtmp(ch.id)}>
                      停止直推
                    </button>
                  ) : (
                    <button
                      className="btn btn-primary btn-xs"
                      disabled={!ch.rtmpUrl.trim()}
                      onClick={() => props.onStartRtmp(ch)}
                    >
                      启动本频道 RTMP 直推
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}