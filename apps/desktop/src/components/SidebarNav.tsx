import React from 'react';
import type { WorkspaceId } from '../types/studio';

interface SidebarNavProps {
  active: WorkspaceId;
  onChange: (id: WorkspaceId) => void;
  liveCount: number;
  obsConnected: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceId; label: string; short: string; icon: React.ReactNode }> = [
  {
    id: 'avatar',
    label: 'Avatar 数字人导播',
    short: '数字人',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="8" r="4" />
        <path d="M5 20c0-3.8 3.1-6.5 7-6.5s7 2.7 7 6.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'assets',
    label: '本地与 Vidu 资产中心',
    short: '资产库',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 7l8-4 8 4-8 4-8-4z" />
        <path d="M4 12l8 4 8-4M4 17l8 4 8-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'output',
    label: '推流与虚拟摄像头',
    short: '推流输出',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M19.1 4.9c3.9 3.9 3.9 10.3 0 14.2" strokeLinecap="round" />
        <path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
        <circle cx="12" cy="12" r="1.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'history',
    label: '会话历史与录播查询',
    short: '会话历史',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 5h16v14H4z" rx="2" />
        <path d="M8 10h8M8 14h5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'about',
    label: '关于 Vidu S3 Studio Free',
    short: '关于开源',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

export function SidebarNav({ active, onChange, liveCount, obsConnected }: SidebarNavProps) {
  return (
    <nav className="studio-rail" aria-label="主工作区导航">
      <div className="rail-items">
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              className={`rail-btn ${isActive ? 'active' : ''}`}
              onClick={() => onChange(item.id)}
              title={item.label}
            >
              <span className="rail-icon">{item.icon}</span>
              <span className="rail-label">{item.short}</span>
              {item.id === 'avatar' && liveCount > 0 && <span className="rail-badge live">{liveCount}</span>}
              {item.id === 'output' && obsConnected && <span className="rail-dot ok" />}
            </button>
          );
        })}
      </div>
      <div className="rail-footer">
        <span className="rail-ver">OSS v1.0</span>
      </div>
    </nav>
  );
}