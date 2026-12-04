import React from 'react';
import { DEFAULT_ABOUT_CONFIG } from '../types/studio';

export function AboutView() {
  const about = DEFAULT_ABOUT_CONFIG;

  return (
    <div className="workspace-scroll">
      <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Hero Card */}
        <section
          className="panel-card"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            padding: '24px 28px',
            background:
              'linear-gradient(135deg, rgba(16,24,44,0.95) 0%, rgba(22,30,58,0.92) 55%, rgba(36,24,62,0.92) 100%)',
            border: '1px solid rgba(99, 102, 241, 0.35)',
          }}
        >
          <img
            src="./app-icon.png"
            alt={about.appName}
            style={{
              width: 96,
              height: 96,
              borderRadius: 22,
              boxShadow: '0 12px 32px rgba(56, 189, 248, 0.28)',
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '0.01em' }}>
                {about.appName}
              </h1>
              <span
                className="badge"
                style={{
                  background: 'rgba(56, 189, 248, 0.16)',
                  color: '#7dd3fc',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  padding: '2px 10px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {about.version}
              </span>
              <span
                className="badge"
                style={{
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#6ee7b7',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  padding: '2px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                }}
              >
                {about.license} · 零后台纯本地
              </span>
            </div>
            <p style={{ margin: '8px 0 12px', color: '#cbd5e1', fontSize: 14, lineHeight: 1.55 }}>
              {about.tagline}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 14px',
                  borderRadius: 10,
                  background: 'rgba(139, 92, 246, 0.16)',
                  border: '1px solid rgba(139, 92, 246, 0.42)',
                }}
              >
                <span style={{ fontSize: 12, color: '#c4b5fd' }}>开源作者</span>
                <strong style={{ fontSize: 14, color: '#f5f3ff' }}>{about.author}</strong>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => window.open(about.githubUrl, '_blank', 'noopener,noreferrer')}
                style={{ padding: '6px 14px', fontSize: 12.5 }}
              >
                访问 GitHub 开源主页
              </button>
            </div>
          </div>
        </section>

        {/* Description & Highlights */}
        <section className="panel-card" style={{ padding: '20px 24px' }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>项目简介</h3>
          <p style={{ margin: 0, color: '#cbd5e1', fontSize: 13.5, lineHeight: 1.75 }}>
            {about.description}
          </p>

          <h3 style={{ margin: '20px 0 12px', fontSize: 15 }}>核心特性</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
            {about.highlights.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(148, 163, 184, 0.16)',
                  fontSize: 13,
                  color: '#e2e8f0',
                  lineHeight: 1.5,
                }}
              >
                <span style={{ color: '#38bdf8', fontWeight: 800 }}>✦</span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy & Key Security Notice */}
        <section
          className="panel-card"
          style={{
            padding: '16px 20px',
            borderLeft: '3px solid #10b981',
            background: 'rgba(16, 185, 129, 0.08)',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: '#6ee7b7', marginBottom: 6 }}>
            隐私与 API Key 安全说明
          </div>
          <div style={{ fontSize: 13.5, color: '#e2e8f0', lineHeight: 1.7 }}>
            本软件为纯本地开源桌面应用，不包含任何自建后台或遥测上报。您填写的 Vidu S3 API Key 仅通过系统级{' '}
            <code>safeStorage</code> 加密保存在本机，所有接口请求直接发往 Vidu 官方服务器（
            <code>api.vidu.cn</code> / <code>api.vidu.com</code>）。
          </div>
        </section>

        <div className="muted" style={{ textAlign: 'center', fontSize: 12, padding: '4px 0 16px' }}>
          <span>{about.copyright}</span>
        </div>
      </div>
    </div>
  );
}