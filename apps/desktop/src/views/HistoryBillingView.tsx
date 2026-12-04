import React, { useState } from 'react';
import { OFFICIAL_PRICING, type LiveRecordingResponse, type LiveSessionInfo } from '@vidus3/vidu-sdk';
import { createChannelHttpClient } from '../services/desktopApi';
import type { LiveChannel } from '../types/studio';

interface HistoryBillingViewProps {
  channel: LiveChannel;
  onNotify: (type: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

export function HistoryBillingView({ channel, onNotify }: HistoryBillingViewProps) {
  const [sessions, setSessions] = useState<LiveSessionInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<LiveSessionInfo | null>(null);
  const [recording, setRecording] = useState<LiveRecordingResponse['recording'] | null>(null);

  const getClient = () => {
    if (!channel.apiKey.trim()) {
      throw new Error('请先在「数字人导播 → 密钥/设定」填入您的 Vidu S3 API Key');
    }
    return createChannelHttpClient({
      region: channel.region,
      apiKey: channel.apiKey.trim(),
    });
  };

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await getClient().listLiveSessions(0, 30);
      setSessions(res.lives ?? []);
      onNotify('success', `已拉取 ${res.lives?.length ?? 0} 条官方历史会话记录`);
    } catch (err) {
      onNotify('error', `拉取历史会话失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const inspectSession = async (live: LiveSessionInfo) => {
    setSelected(live);
    setRecording(null);
    try {
      const http = getClient();
      const [detail, rec] = await Promise.all([
        http.getLiveSession(live.id),
        http.getLiveRecording(live.id).catch(() => null),
      ]);
      setSelected(detail.live);
      if (rec?.recording) setRecording(rec.recording);
    } catch (err) {
      onNotify('error', `查询详情失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="workspace-page">
      <div className="page-topbar">
        <div>
          <h2>会话历史与官方录播查询</h2>
          <p className="muted">
            使用您自己的 Vidu S3 API Key 直接查询官方历史直播会话、精准结算时长与录播视频下载链接（零后台中转）。
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => void loadHistory()} disabled={loading}>
          {loading ? '查询中...' : '拉取 Vidu 官方历史会话'}
        </button>
      </div>

      {/* Official Pricing Reference */}
      <div className="card" style={{ marginBottom: 14, padding: '14px 18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Vidu S3 官方计费参考（按秒精准结算）</div>
            <div className="muted small" style={{ marginTop: 4 }}>
              当前节点：<strong>{channel.region === 'cn' ? '中国大陆 (api.vidu.cn)' : '海外国际 (api.vidu.com)'}</strong> ·
              官方参考价：<strong>{OFFICIAL_PRICING.creditsPerSecond} 积分/秒</strong>（约 ¥
              {(OFFICIAL_PRICING.rmbPerCredit * OFFICIAL_PRICING.creditsPerSecond * 60).toFixed(2)}/分钟）。具体以 Vidu 官方控制台账单为准。
            </div>
          </div>
          <span className="pill pill-idle">
            {channel.apiKey.trim() ? '自有 Key 已配置' : '未配置 Vidu Key'}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 14, alignItems: 'start' }}>
        {/* Left: Session list */}
        <div className="card">
          <div className="kv-row" style={{ marginBottom: 10 }}>
            <strong>历史会话列表（最近 30 条）</strong>
            <span className="muted small">{sessions.length} 条记录</span>
          </div>
          {sessions.length === 0 ? (
            <div className="empty-box" style={{ padding: '28px 16px' }}>
              点击右上角「拉取 Vidu 官方历史会话」查看当前 API Key 下的历史开播记录与结算明细。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 520, overflowY: 'auto' }}>
              {sessions.map((s) => {
                const isSel = selected?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`list-row-btn ${isSel ? 'active' : ''}`}
                    onClick={() => void inspectSession(s)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: isSel ? '1px solid rgba(56,189,248,0.6)' : '1px solid rgba(148,163,184,0.16)',
                      background: isSel ? 'rgba(56,189,248,0.1)' : 'rgba(15,23,42,0.5)',
                      color: '#e2e8f0',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span className="mono" style={{ fontSize: 12.5, fontWeight: 700 }}>
                        {s.id}
                      </span>
                      <span className="pill pill-idle" style={{ fontSize: 11 }}>
                        {s.status || 'unknown'}
                      </span>
                    </div>
                    <div className="muted small" style={{ marginTop: 4, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      <span>计费：{s.billed_seconds ?? 0} 秒</span>
                      <span>消耗：{s.credits_cost ?? s.billed_seconds ?? 0} 积分</span>
                      {s.created_at && <span>时间：{new Date(s.created_at).toLocaleString()}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Session details & recording */}
        <div className="card">
          <strong style={{ display: 'block', marginBottom: 10 }}>会话详情与录播回放</strong>
          {!selected ? (
            <div className="empty-box" style={{ padding: '28px 16px' }}>
              在左侧点击任意一条会话记录，即可查看官方详情和录播回放链接。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <div className="kv-row">
                <span className="muted">Live ID</span>
                <span className="mono">{selected.id}</span>
              </div>
              <div className="kv-row">
                <span className="muted">状态</span>
                <span>{selected.status || '-'}</span>
              </div>
              <div className="kv-row">
                <span className="muted">计费时长</span>
                <span className="mono">{selected.billed_seconds ?? 0} 秒</span>
              </div>
              <div className="kv-row">
                <span className="muted">官方积分消耗</span>
                <span className="mono">{selected.credits_cost ?? selected.billed_seconds ?? 0} 积分</span>
              </div>
              {selected.created_at && (
                <div className="kv-row">
                  <span className="muted">创建时间</span>
                  <span>{new Date(selected.created_at).toLocaleString()}</span>
                </div>
              )}

              <div style={{ borderTop: '1px solid rgba(148,163,184,0.16)', paddingTop: 10, marginTop: 4 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>官方录播回放</div>
                {recording?.download_url ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <video
                      src={recording.download_url}
                      controls
                      style={{ width: '100%', maxHeight: 280, borderRadius: 10, background: '#000' }}
                    />
                    <a
                      href={recording.download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ textAlign: 'center', textDecoration: 'none' }}
                    >
                      在浏览器中打开 / 下载录播视频
                    </a>
                  </div>
                ) : (
                  <div className="muted small">
                    当前会话未开启录制或录播尚在合成中（可在导播台「密钥/设定」勾选开启官方录制）。
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}