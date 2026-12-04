import OBSWebSocket from 'obs-websocket-js';

export interface ObsConnectionConfig {
  url: string;
  password?: string;
}

export interface ObsStatusSnapshot {
  connected: boolean;
  obsVersion?: string;
  streaming: boolean;
  recording: boolean;
  virtualCamActive: boolean;
  currentScene?: string;
  scenes: string[];
  error?: string;
}

export class ObsController {
  private readonly obs = new OBSWebSocket();
  private connected = false;

  async connect(cfg: ObsConnectionConfig): Promise<ObsStatusSnapshot> {
    try {
      if (this.connected) {
        await this.disconnect();
      }
      const url = cfg.url.trim() || 'ws://127.0.0.1:4455';
      await this.obs.connect(url, cfg.password || undefined, {
        rpcVersion: 1,
      });
      this.connected = true;
      this.obs.once('ConnectionClosed', () => {
        this.connected = false;
      });
      return this.getStatus();
    } catch (error) {
      this.connected = false;
      return {
        connected: false,
        streaming: false,
        recording: false,
        virtualCamActive: false,
        scenes: [],
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connected) return;
    try {
      await this.obs.disconnect();
    } catch {
      // ignore close errors
    }
    this.connected = false;
  }

  async getStatus(): Promise<ObsStatusSnapshot> {
    if (!this.connected) {
      return {
        connected: false,
        streaming: false,
        recording: false,
        virtualCamActive: false,
        scenes: [],
      };
    }
    try {
      const [ver, stream, rec, vcam, sceneList] = await Promise.all([
        this.obs.call('GetVersion'),
        this.obs.call('GetStreamStatus'),
        this.obs.call('GetRecordStatus'),
        this.obs.call('GetVirtualCamStatus').catch(() => ({ outputActive: false })),
        this.obs.call('GetSceneList'),
      ]);
      const scenes = (sceneList.scenes ?? [])
        .map((s) => String((s as Record<string, unknown>).sceneName ?? ''))
        .filter(Boolean);

      return {
        connected: true,
        obsVersion: ver.obsVersion,
        streaming: Boolean(stream.outputActive),
        recording: Boolean(rec.outputActive),
        virtualCamActive: Boolean(vcam.outputActive),
        currentScene: sceneList.currentProgramSceneName,
        scenes,
      };
    } catch (error) {
      return {
        connected: this.connected,
        streaming: false,
        recording: false,
        virtualCamActive: false,
        scenes: [],
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async bindChannelScene(params: {
    channelId: string;
    channelName: string;
    stageUrl: string;
    width: number;
    height: number;
    switchToScene?: boolean;
  }): Promise<{ ok: boolean; sceneName: string; inputName: string; error?: string }> {
    const sceneName = `ViduS3 - ${params.channelName}`;
    const inputName = `ViduS3_Source_${params.channelId}`;
    if (!this.connected) {
      return { ok: false, sceneName, inputName, error: 'OBS 未连接，请先连接本机 OBS WebSocket' };
    }
    try {
      const sceneList = await this.obs.call('GetSceneList');
      const existingScenes = new Set(
        (sceneList.scenes ?? []).map((s) => String((s as Record<string, unknown>).sceneName ?? ''))
      );
      if (!existingScenes.has(sceneName)) {
        await this.obs.call('CreateScene', { sceneName });
      }

      const inputs = await this.obs.call('GetInputList');
      const existingInputs = new Set(
        (inputs.inputs ?? []).map((i) => String((i as Record<string, unknown>).inputName ?? ''))
      );

      if (existingInputs.has(inputName)) {
        await this.obs.call('SetInputSettings', {
          inputName,
          inputSettings: {
            url: params.stageUrl,
            width: params.width,
            height: params.height,
            reroute_audio: true,
          },
          overlay: true,
        });
      } else {
        await this.obs.call('CreateInput', {
          sceneName,
          inputName,
          inputKind: 'browser_source',
          inputSettings: {
            url: params.stageUrl,
            width: params.width,
            height: params.height,
            fps: 30,
            reroute_audio: true,
            shutdown: false,
          },
          sceneItemEnabled: true,
        });
      }

      if (params.switchToScene !== false) {
        await this.obs.call('SetCurrentProgramScene', { sceneName });
      }
      return { ok: true, sceneName, inputName };
    } catch (error) {
      return {
        ok: false,
        sceneName,
        inputName,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async toggleStream(start: boolean, rtmpServer?: string, rtmpKey?: string): Promise<ObsStatusSnapshot> {
    if (!this.connected) return this.getStatus();
    if (start && rtmpServer && rtmpKey) {
      await this.obs.call('SetStreamServiceSettings', {
        streamServiceType: 'rtmp_custom',
        streamServiceSettings: {
          server: rtmpServer.trim(),
          key: rtmpKey.trim(),
        },
      });
    }
    if (start) {
      await this.obs.call('StartStream');
    } else {
      await this.obs.call('StopStream');
    }
    return this.getStatus();
  }

  async toggleVirtualCam(start: boolean): Promise<ObsStatusSnapshot> {
    if (!this.connected) return this.getStatus();
    if (start) {
      await this.obs.call('StartVirtualCam');
    } else {
      await this.obs.call('StopVirtualCam');
    }
    return this.getStatus();
  }

  async toggleRecord(start: boolean): Promise<ObsStatusSnapshot> {
    if (!this.connected) return this.getStatus();
    if (start) {
      await this.obs.call('StartRecord');
    } else {
      await this.obs.call('StopRecord');
    }
    return this.getStatus();
  }
}