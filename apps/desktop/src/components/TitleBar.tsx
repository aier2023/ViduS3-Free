import React from 'react';
import { getDesktopBridge, type ObsStatusSnapshot } from '../services/desktopApi';
import type { WorkspaceId } from '../types/studio';

const WORKSPACE_TITLES: Record<WorkspaceId, string> = {
  avatar: 'S3 Avatar 实时数字人导播台',
  assets: '本地与 Vidu 资产中心',
  output: '推流输出与 OBS 原生联动中心',
  history: '会话历史与官方录播查询',
  about: '关于 Vidu S3 Studio Free',
};

interface TitleBarProps {
  workspace: WorkspaceId;
  hasApiKey: boolean;
  liveCount: number;
  cpuCores: number;
  totalMemoryGb: number;
  obsStatus: ObsStatusSnapshot;
  liveElapsedSeconds: number;
  totalCredits: number;
  totalRmb: number;
  onOpenAbout: () => void;
}

export function TitleBar(props: TitleBarProps) {
  const bridge = getDesktopBridge();

  return (
    <header className="studio-titlebar">
      <div className="titlebar-left">
        <img
          src="./app-icon.png"
          alt="Vidu S3 Studio Free"
          className="brand-mark"
          style={{ width: 24, height: 24, borderRadius: 6, objectFit: 'cover', background: 'transparent', padding: 0 }}
        />
        <div className="brand-copy">
          <span className="brand-name">Vidu S3 Studio Free</span>
          <span className="brand-sep">/</span>
          <span className="brand-page">{WORKSPACE_TITLES[props.workspace]}</span>
        </div>
        <button
          className="tier-pill tier-free"
          onClick={props.onOpenAbout}
          title="开源免费版（MIT）· 本地运行 · 自填 Vidu API Key 直连官方"
        >
          开源免费版 · BYOK
        </button>
      </div>

      <div className="titlebar-right">
        <div className="telemetry-chip">
          <span className={`dot ${props.liveCount > 0 ? 'dot-live' : 'dot-idle'}`} />
          <span>
            {props.liveCount > 0 ? '直播中' : '待机'} ({props.cpuCores}C/{props.totalMemoryGb}G)
          </span>
        </div>
        <div className="telemetry-chip">
          <span className={`dot ${props.obsStatus.connected ? 'dot-ok' : 'dot-idle'}`} />
          <span>{props.obsStatus.connected ? 'OBS 已连' : 'OBS 未连'}</span>
        </div>
        <div className="telemetry-chip mono" title="使用您自己的 Vidu S3 API Key 直连官方接口，仅消耗官方账号额度">
          <span style={{ color: props.hasApiKey ? '#6ee7b7' : '#fcd34d', fontWeight: 700 }}>
            {props.hasApiKey ? '自有 Key 已就绪' : '请填写 Vidu Key'}
          </span>
          {props.liveCount > 0 && props.liveElapsedSeconds > 0 && (
            <span className="muted">
              · 本场 {props.liveElapsedSeconds}秒 (约 {props.totalCredits} 积分 / ¥{props.totalRmb.toFixed(2)})
            </span>
          )}
        </div>

        <div className="window-controls">
          <button
            className="win-btn"
            onClick={() => void bridge?.minimizeWindow()}
            title="最小化"
            aria-label="最小化"
          >
            <svg width="12" height="12" viewBox="0 0 12 12">
              <path d="M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
          <button
            className="win-btn"
            onClick={() => void bridge?.toggleMaximizeWindow()}
            title="最大化/还原"
            aria-label="最大化"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
            </svg>
          </button>
          <button
            className="win-btn win-close"
            onClick={() => void bridge?.closeWindow()}
            title="关闭"
            aria-label="关闭"
          >
            <svg width="12" height="12" viewBox="0 0 12 12">
              <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}