import React, { useEffect, useRef, useState } from 'react';
import type { AudioRoutingConfig } from '../types/studio';

interface MicDirectorCardProps {
  channelId: string;
  channelName: string;
  channelLive: boolean;
  audioRouting: AudioRoutingConfig;
  onUpdateAudio: (patch: Partial<AudioRoutingConfig>) => void;
  onSendVoiceCommand: (channelId: string, text: string, mode: 'command' | 'repeat') => void;
  onTriggerQuickAction: (actionText: string) => void;
  onNotify: (type: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function MicDirectorCard(props: MicDirectorCardProps) {
  const { audioRouting } = props;
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [listening, setListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [lastTranscript, setLastTranscript] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const lockedChannelIdRef = useRef<string>(props.channelId);
  const onSendVoiceRef = useRef(props.onSendVoiceCommand);
  onSendVoiceRef.current = props.onSendVoiceCommand;

  useEffect(() => {
    void navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((list) => setDevices(list.filter((d) => d.kind === 'audioinput')))
      .catch(() => {});
    return () => {
      stopMicListening();
    };
  }, []);

  // 切换直播频道时强制停止上一频道的语音识别监听，彻底杜绝多房间语音指令串房
  useEffect(() => {
    if (lockedChannelIdRef.current !== props.channelId) {
      stopMicListening();
      lockedChannelIdRef.current = props.channelId;
      setLastTranscript('');
    }
  }, [props.channelId]);

  const stopMicListening = () => {
    setListening(false);
    setMicLevel(0);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startMicListening = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio:
          audioRouting.micDeviceId && audioRouting.micDeviceId !== 'default'
            ? { deviceId: { exact: audioRouting.micDeviceId } }
            : true,
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setMicLevel(Math.min(100, Math.round(avg * 1.8)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      const boundChannelId = props.channelId;
      lockedChannelIdRef.current = boundChannelId;
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (Ctor) {
        const rec = new Ctor();
        rec.lang = 'zh-CN';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          const lastIdx = ev.results.length - 1;
          const res = ev.results[lastIdx];
          const text = res?.[0]?.transcript?.trim() || '';
          if (text) setLastTranscript(text);
          if (res?.isFinal && text && lockedChannelIdRef.current === boundChannelId) {
            onSendVoiceRef.current(boundChannelId, text, audioRouting.micMode);
          }
        };
        rec.onerror = (ev) => {
          props.onNotify('warn', `语音识别提示：${ev.error || '请检查麦克风或网络'}（您仍可使用下方快捷指令或文字控场）`);
        };
        rec.onend = () => {
          setListening(false);
        };
        rec.start();
        recognitionRef.current = rec;
      } else {
        props.onNotify('info', '已开启麦克风电平监测；当前内核未内置离线语音转文字，可配合快捷动作按钮控场。');
      }

      setListening(true);
    } catch (err) {
      props.onNotify('error', `无法访问麦克风：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="card-title">多音频路由（观众推流音轨 vs 主播控场麦克风）</div>
        <div className="hint">
          直播推流默认发送电脑内数字人语音（可选混入桌面伴奏/视频音）；主播本地麦克风默认<strong>仅用于控制当前频道「{props.channelName}」的数字人</strong>（允许打断当前口播，切换频道自动断开，绝不串房），不会泄露给直播间观众。
        </div>

        <div className="field">
          <label>送给直播间观众的推流声音来源</label>
          <select
            value={audioRouting.broadcastAudioMode}
            onChange={(e) =>
              props.onUpdateAudio({
                broadcastAudioMode: e.target.value as 'avatar-only' | 'avatar-and-desktop',
              })
            }
          >
            <option value="avatar-only">仅输出 Vidu 数字人语音（推荐，最纯净）</option>
            <option value="avatar-and-desktop">数字人语音 + 电脑桌面/视频伴奏声音</option>
          </select>
        </div>

        <div className="field-grid-2">
          <div className="field">
            <label>数字人音量：{audioRouting.avatarVolume}%</label>
            <input
              type="range"
              min={0}
              max={100}
              value={audioRouting.avatarVolume}
              onChange={(e) => props.onUpdateAudio({ avatarVolume: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>桌面/伴奏音量：{audioRouting.desktopVolume}%</label>
            <input
              type="range"
              min={0}
              max={100}
              value={audioRouting.desktopVolume}
              onChange={(e) => props.onUpdateAudio({ desktopVolume: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="check-row">
          <label>
            <input
              type="checkbox"
              checked={audioRouting.micToAudience}
              onChange={(e) => props.onUpdateAudio({ micToAudience: e.target.checked })}
            />
            允许主播麦克风声音同时混入直播间观众（默认关闭，保护后台指挥不穿帮）
          </label>
        </div>
      </div>

      <div className="card">
        <div className="kv-row">
          <div className="card-title" style={{ marginBottom: 0 }}>
            麦克风语音控场（用嘴命令数字人）
          </div>
          <span className={`pill ${listening ? 'pill-live' : 'pill-idle'}`}>
            {listening ? '监听中' : '未开启'}
          </span>
        </div>

        <div className="field-grid-2">
          <div className="field">
            <label>控场麦克风设备</label>
            <select
              value={audioRouting.micDeviceId}
              onChange={(e) => props.onUpdateAudio({ micDeviceId: e.target.value })}
            >
              <option value="default">系统默认麦克风</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `麦克风 ${d.deviceId.slice(0, 6)}`}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>麦克风控制模式</label>
            <select
              value={audioRouting.micMode}
              onChange={(e) => props.onUpdateAudio({ micMode: e.target.value as 'command' | 'repeat' })}
            >
              <option value="command">指挥模式（命令数字人做动作/按要点回答）</option>
              <option value="repeat">口播模式（数字人用它的音色原话播报）</option>
            </select>
          </div>
        </div>

        <div className="mic-meter-track">
          <div className="mic-meter-fill" style={{ width: `${micLevel}%` }} />
        </div>

        <button
          className={`btn ${listening ? 'btn-danger' : 'btn-primary'} btn-sm full`}
          onClick={() => (listening ? stopMicListening() : void startMicListening())}
        >
          {listening ? '停止麦克风语音控场' : '开启麦克风语音控场（边说边控制数字人）'}
        </button>

        {lastTranscript && (
          <div className="hint" style={{ marginTop: 6 }}>
            最近语音指令：<strong style={{ color: '#e6edf7' }}>{lastTranscript}</strong>
          </div>
        )}

        <div className="divider" />
        <div className="small muted" style={{ marginBottom: 6 }}>
          一键快捷动作/口播（无需打字）：
        </div>
        <div className="quick-chip-grid">
          <button
            className="btn btn-ghost btn-xs"
            disabled={!props.channelLive}
            onClick={() => props.onTriggerQuickAction('热情地向镜头挥手微笑打招呼')}
          >
            挥手欢迎新粉
          </button>
          <button
            className="btn btn-ghost btn-xs"
            disabled={!props.channelLive}
            onClick={() => props.onTriggerQuickAction('双手比心并点头致谢')}
          >
            比心感谢礼物
          </button>
          <button
            className="btn btn-ghost btn-xs"
            disabled={!props.channelLive}
            onClick={() => props.onSendVoiceCommand(props.channelId, '提醒大家点击左上角关注和下方小黄车下单，今天有限时福利！', 'command')}
          >
            引导关注/下单
          </button>
          <button
            className="btn btn-ghost btn-xs"
            disabled={!props.channelLive}
            onClick={() => props.onTriggerQuickAction('侧身展示服装版型与细节')}
          >
            侧身展示穿搭
          </button>
        </div>
      </div>
    </div>
  );
}