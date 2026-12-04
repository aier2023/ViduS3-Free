import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_PLATFORM_RULES, type PlatformId } from '@vidus3/interaction-engine';
import { getDesktopBridge, type EmbeddedCollectorConfig } from '../services/desktopApi';

interface EmbeddedLiveRoomProps {
  channelId: string;
  platform: PlatformId;
  roomInput: string;
  collectorCount: number;
  visible: boolean;
  onToggleVisible: () => void;
  onPopoutWindow: () => void;
}

interface ElectronWebViewElement extends HTMLElement {
  src: string;
  partition: string;
  preload: string;
  reload: () => void;
  setAudioMuted: (muted: boolean) => void;
  executeJavaScript: (code: string) => Promise<unknown>;
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

export function EmbeddedLiveRoom(props: EmbeddedLiveRoomProps) {
  const { channelId, platform, roomInput, visible } = props;
  const [config, setConfig] = useState<EmbeddedCollectorConfig | null>(null);
  const [muted, setMuted] = useState(true);
  const [statusText, setStatusText] = useState('准备加载直播间...');
  const webviewRef = useRef<ElectronWebViewElement | null>(null);

  const platformName = DEFAULT_PLATFORM_RULES[platform]?.name ?? platform;

  useEffect(() => {
    if (!visible) return;
    const bridge = getDesktopBridge();
    if (!bridge) {
      setStatusText('当前为浏览器预览态，桌面端内将直接显示内嵌直播间与弹幕采集');
      return;
    }
    let cancelled = false;
    setStatusText(`正在加载 ${platformName} 直播间...`);
    void bridge
      .resolveEmbeddedCollector({ channelId, platform, roomInput })
      .then((res) => {
        if (!cancelled) {
          setConfig(res);
          setStatusText(`已内嵌直显 · 独立隔离分区 ${res.partition}`);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatusText(`加载失败：${err instanceof Error ? err.message : String(err)}`);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [channelId, platform, roomInput, visible, platformName]);

  useEffect(() => {
    const el = webviewRef.current;
    if (!el || !config) return;
    const onDomReady = () => {
      try {
        el.setAudioMuted(muted);
        void el.executeJavaScript(config.script).catch(() => {});
        setStatusText(`内嵌直播间运行中 · 自动采集弹幕/礼物已就绪`);
      } catch {
        // ignore webview readiness race
      }
    };
    const onDidNavigate = () => {
      try {
        void el.executeJavaScript(config.script).catch(() => {});
      } catch {
        // ignore
      }
    };
    el.addEventListener('dom-ready', onDomReady);
    el.addEventListener('did-navigate-in-page', onDidNavigate);
    return () => {
      el.removeEventListener('dom-ready', onDomReady);
      el.removeEventListener('did-navigate-in-page', onDidNavigate);
    };
  }, [config, muted]);

  useEffect(() => {
    try {
      webviewRef.current?.setAudioMuted(muted);
    } catch {
      // ignore before dom-ready
    }
  }, [muted]);

  if (!visible) {
    return (
      <div className="embedded-room-collapsed">
        <span className="muted small">
          直播间内嵌画面已折叠（{platformName} · 已采 {props.collectorCount} 条）
        </span>
        <div className="inline-group">
          <button className="btn btn-secondary btn-xs" onClick={props.onToggleVisible}>
            展开内嵌直播间
          </button>
          <button className="btn btn-ghost btn-xs" onClick={props.onPopoutWindow}>
            独立窗口打开
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="embedded-room-box">
      <div className="embedded-room-bar">
        <div className="inline-group" style={{ gap: 8 }}>
          <span className="pill pill-live">内嵌直显</span>
          <strong className="small">{platformName} 源直播间</strong>
          <span className="muted small">{statusText}</span>
          <span className="mini-tag ok">已采 {props.collectorCount} 条</span>
        </div>
        <div className="inline-group" style={{ gap: 6 }}>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => setMuted((m) => !m)}
            title="默认静音直播间防止回声干扰数字人"
          >
            {muted ? '已静音（防回声）' : '直播间有声'}
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => {
              try {
                webviewRef.current?.reload();
              } catch {
                // ignore
              }
            }}
          >
            刷新
          </button>
          <button className="btn btn-ghost btn-xs" onClick={props.onPopoutWindow}>
            独立大窗（扫码登录）
          </button>
          <button className="btn btn-ghost btn-xs" onClick={props.onToggleVisible}>
            收起
          </button>
        </div>
      </div>

      <div className="embedded-room-viewport">
        {config ? (
          React.createElement('webview', {
            ref: webviewRef,
            src: config.url,
            partition: config.partition,
            preload: config.preloadPath,
            allowpopups: 'true',
            className: 'embedded-webview',
          })
        ) : (
          <div className="embedded-room-placeholder">
            <div className="small">{statusText}</div>
            <div className="muted small">在上方输入房间号或直播间链接后，此处直接显示画面并自动采集评论区与礼物。</div>
          </div>
        )}
      </div>
    </div>
  );
}