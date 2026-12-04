import { VIDU_HOSTS } from './capabilities.js';
import type {
  ActionItem,
  ActionLibrary,
  AvatarAsset,
  CloneVoiceRequest,
  CreateActionRequest,
  CreateAvatarSessionRequest,
  CreateAvatarSessionResponse,
  CreateEditingSessionRequest,
  CreateEditingSessionResponse,
  CreateMemoryRequest,
  KnowledgeBase,
  KnowledgeDocument,
  LiveRecordingResponse,
  LiveSessionInfo,
  MemoryItem,
  RecaptionRequest,
  RecaptionResponse,
  SearchMemoryRequest,
  UpdateActionRequest,
  ViduClientConfig,
} from './types.js';

export class ViduApiError extends Error {
  readonly status: number;
  readonly code?: number;
  readonly reason?: string;
  readonly traceId?: string;
  readonly rawBody: string;

  constructor(
    message: string,
    options: { status: number; code?: number; reason?: string; traceId?: string; rawBody: string }
  ) {
    super(message);
    this.name = 'ViduApiError';
    this.status = options.status;
    this.code = options.code;
    this.reason = options.reason;
    this.traceId = options.traceId;
    this.rawBody = options.rawBody;
  }
}

type AuthScheme = 'token' | 'raw';

export class ViduHttpClient {
  private readonly config: ViduClientConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ViduClientConfig) {
    this.config = config;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  getBaseUrl(): string {
    if (this.config.proxyBaseUrl) {
      return this.config.proxyBaseUrl.replace(/\/+$/, '');
    }
    return VIDU_HOSTS[this.config.region].http;
  }

  getWsBaseUrl(): string {
    return VIDU_HOSTS[this.config.region].ws;
  }

  private buildHeaders(scheme: AuthScheme): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.proxyBaseUrl) {
      if (this.config.proxyToken) {
        headers['Authorization'] = `Bearer ${this.config.proxyToken}`;
      }
      headers['X-Vidu-Region'] = this.config.region;
      headers['X-Vidu-Auth-Scheme'] = scheme;
      return headers;
    }

    if (!this.config.apiKey) {
      throw new Error('ViduHttpClient requires apiKey in BYOK mode or proxyBaseUrl in managed mode.');
    }

    const cleanKey = this.config.apiKey.trim().replace(/^Token\s+/i, '');
    headers['Authorization'] = scheme === 'token' ? `Token ${cleanKey}` : cleanKey;
    return headers;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    scheme: AuthScheme,
    body?: unknown
  ): Promise<T> {
    const url = `${this.getBaseUrl()}${path}`;
    const response = await this.fetchImpl(url, {
      method,
      headers: this.buildHeaders(scheme),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const rawBody = await response.text();
    let parsed: Record<string, unknown> | null = null;
    if (rawBody) {
      try {
        parsed = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const metadata = (parsed?.metadata as Record<string, unknown> | undefined) ?? undefined;
      throw new ViduApiError(
        String(parsed?.message || `Vidu HTTP ${response.status} on ${method} ${path}`),
        {
          status: response.status,
          code: typeof parsed?.code === 'number' ? parsed.code : undefined,
          reason: typeof parsed?.reason === 'string' ? parsed.reason : undefined,
          traceId: typeof metadata?.trace_id === 'string' ? metadata.trace_id : undefined,
          rawBody,
        }
      );
    }

    return (parsed ?? {}) as T;
  }

  // ==================== Avatar Live Sessions ====================

  async createAvatarSession(req: CreateAvatarSessionRequest): Promise<CreateAvatarSessionResponse> {
    const payload: CreateAvatarSessionRequest = {
      model: 'vidu-s3',
      call_mode: 'video',
      resolution: '720p',
      ...req,
    };
    return this.request<CreateAvatarSessionResponse>('POST', '/live/s_avatar/realtime', 'token', payload);
  }

  async getLiveSession(liveId: string): Promise<{ live: LiveSessionInfo }> {
    return this.request<{ live: LiveSessionInfo }>(
      'GET',
      `/live/v1/lives/${encodeURIComponent(liveId)}`,
      'token'
    );
  }

  async listLiveSessions(page = 0, pageSize = 20): Promise<{
    total: number;
    lives: LiveSessionInfo[];
    next_page_token?: string;
  }> {
    const q = new URLSearchParams({
      'pager.page': String(Math.max(0, page)),
      'pager.pagesz': String(Math.min(100, Math.max(1, pageSize))),
    });
    return this.request('GET', `/live/v1/lives?${q.toString()}`, 'token');
  }

  async getLiveRecording(liveId: string): Promise<LiveRecordingResponse> {
    return this.request<LiveRecordingResponse>(
      'GET',
      `/live/v1/lives/${encodeURIComponent(liveId)}/recording`,
      'token'
    );
  }

  // ==================== Editing Live Sessions ====================

  async createEditingSession(req: CreateEditingSessionRequest): Promise<CreateEditingSessionResponse> {
    const payload: CreateEditingSessionRequest = {
      enhance: true,
      resolution: '720p',
      moderation: 'strict',
      ...req,
      model: 'vidu-s3',
    };
    return this.request<CreateEditingSessionResponse>('POST', '/live/v1/streams', 'raw', payload);
  }

  async recaptionEditingPrompt(req: RecaptionRequest): Promise<RecaptionResponse> {
    const payload: RecaptionRequest = {
      live_type: 'editing',
      model: 'vidu-s3',
      scene: 'editing',
      moderation: 'strict',
      ...req,
    };
    return this.request<RecaptionResponse>('POST', '/live/v1/streams/recaption', 'raw', payload);
  }

  // ==================== Avatar & Voice & Action Assets ====================

  async createAvatarAsset(imageUri: string, name?: string): Promise<AvatarAsset> {
    return this.request<AvatarAsset>('POST', '/live/v1/avatars', 'token', {
      image_uri: imageUri,
      ...(name ? { name } : {}),
    });
  }

  async getAvatarAsset(avatarId: string): Promise<AvatarAsset> {
    return this.request<AvatarAsset>('GET', `/live/v1/avatars/${encodeURIComponent(avatarId)}`, 'token');
  }

  async listAvatarAssets(page = 0, pageSize = 20): Promise<{ total?: number; items?: AvatarAsset[]; avatars?: AvatarAsset[] }> {
    const q = new URLSearchParams({
      'pager.page': String(Math.max(0, page)),
      'pager.pagesz': String(Math.min(100, Math.max(1, pageSize))),
    });
    return this.request('GET', `/live/v1/avatars?${q.toString()}`, 'token');
  }

  async deleteAvatarAsset(avatarId: string): Promise<void> {
    await this.request('DELETE', `/live/v1/avatars/${encodeURIComponent(avatarId)}`, 'token');
  }

  async cloneVoice(req: CloneVoiceRequest): Promise<{ voice: string }> {
    return this.request<{ voice: string }>('POST', '/live/v1/voices/clone', 'token', req);
  }

  async listVoices(): Promise<{
    voices: Array<{ voice: string; provider?: string; language?: string }>;
    public_voices?: Array<{ voice: string; provider?: string; language?: string }>;
  }> {
    return this.request('GET', '/live/v1/voices', 'token');
  }

  async deleteVoice(voiceName: string): Promise<void> {
    await this.request('DELETE', `/live/v1/voices/${encodeURIComponent(voiceName)}`, 'token');
  }

  // ==================== Action Libraries & Actions ====================

  async createActionLibrary(name: string, description?: string): Promise<ActionLibrary> {
    return this.request<ActionLibrary>('POST', '/live/v1/action-libraries', 'token', {
      name,
      ...(description ? { description } : {}),
    });
  }

  async listActionLibraries(page = 0, pageSize = 20): Promise<{ total: number; items: ActionLibrary[] }> {
    const q = new URLSearchParams({
      'pager.page': String(Math.max(0, page)),
      'pager.pagesz': String(Math.min(100, Math.max(1, pageSize))),
    });
    return this.request('GET', `/live/v1/action-libraries?${q.toString()}`, 'token');
  }

  async getActionLibrary(libraryId: string): Promise<ActionLibrary> {
    return this.request<ActionLibrary>(
      'GET',
      `/live/v1/action-libraries/${encodeURIComponent(libraryId)}`,
      'token'
    );
  }

  async updateActionLibrary(
    libraryId: string,
    patch: { name?: string; description?: string }
  ): Promise<ActionLibrary> {
    return this.request<ActionLibrary>(
      'PATCH',
      `/live/v1/action-libraries/${encodeURIComponent(libraryId)}`,
      'token',
      patch
    );
  }

  async deleteActionLibrary(libraryId: string): Promise<void> {
    await this.request('DELETE', `/live/v1/action-libraries/${encodeURIComponent(libraryId)}`, 'token');
  }

  async createAction(libraryId: string, req: CreateActionRequest): Promise<ActionItem> {
    return this.request<ActionItem>(
      'POST',
      `/live/v1/action-libraries/${encodeURIComponent(libraryId)}/actions`,
      'token',
      req
    );
  }

  async listActions(
    libraryId: string,
    page = 0,
    pageSize = 50
  ): Promise<{ total: number; items: ActionItem[] }> {
    const q = new URLSearchParams({
      'pager.page': String(Math.max(0, page)),
      'pager.pagesz': String(Math.min(100, Math.max(1, pageSize))),
    });
    return this.request(
      'GET',
      `/live/v1/action-libraries/${encodeURIComponent(libraryId)}/actions?${q.toString()}`,
      'token'
    );
  }

  async updateAction(
    libraryId: string,
    actionId: string,
    patch: UpdateActionRequest
  ): Promise<ActionItem> {
    return this.request<ActionItem>(
      'PATCH',
      `/live/v1/action-libraries/${encodeURIComponent(libraryId)}/actions/${encodeURIComponent(actionId)}`,
      'token',
      patch
    );
  }

  async deleteAction(libraryId: string, actionId: string): Promise<void> {
    await this.request(
      'DELETE',
      `/live/v1/action-libraries/${encodeURIComponent(libraryId)}/actions/${encodeURIComponent(actionId)}`,
      'token'
    );
  }

  // ==================== Knowledge Bases & Documents ====================

  async createKnowledgeBase(name?: string): Promise<KnowledgeBase> {
    return this.request<KnowledgeBase>('POST', '/live/v1/knowledge-bases', 'token', {
      ...(name ? { name } : {}),
    });
  }

  async listKnowledgeBases(
    page = 0,
    pageSize = 20
  ): Promise<{ total: number; items: KnowledgeBase[]; next_page_token?: string }> {
    const q = new URLSearchParams({
      'pager.page': String(Math.max(0, page)),
      'pager.pagesz': String(Math.min(100, Math.max(1, pageSize))),
    });
    return this.request('GET', `/live/v1/knowledge-bases?${q.toString()}`, 'token');
  }

  async deleteKnowledgeBase(knowledgeBaseId: string): Promise<void> {
    await this.request(
      'DELETE',
      `/live/v1/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}`,
      'token'
    );
  }

  async addKnowledgeDocument(
    knowledgeBaseId: string,
    fileUri: string,
    name?: string
  ): Promise<KnowledgeDocument> {
    return this.request<KnowledgeDocument>(
      'POST',
      `/live/v1/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/documents`,
      'token',
      { file_uri: fileUri, ...(name ? { name } : {}) }
    );
  }

  async listKnowledgeDocuments(
    knowledgeBaseId: string,
    page = 0,
    pageSize = 20
  ): Promise<{ total: number; items: KnowledgeDocument[]; next_page_token?: string }> {
    const q = new URLSearchParams({
      'pager.page': String(Math.max(0, page)),
      'pager.pagesz': String(Math.min(100, Math.max(1, pageSize))),
    });
    return this.request(
      'GET',
      `/live/v1/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/documents?${q.toString()}`,
      'token'
    );
  }

  async deleteKnowledgeDocument(knowledgeBaseId: string, documentId: string): Promise<void> {
    await this.request(
      'DELETE',
      `/live/v1/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/documents/${encodeURIComponent(documentId)}`,
      'token'
    );
  }

  // ==================== Long-term Memories ====================

  async createMemory(req: CreateMemoryRequest): Promise<{ results: MemoryItem[] }> {
    return this.request<{ results: MemoryItem[] }>('POST', '/live/v1/memories', 'token', req);
  }

  async searchMemories(req: SearchMemoryRequest): Promise<{ results: MemoryItem[] }> {
    return this.request<{ results: MemoryItem[] }>('POST', '/live/v1/memories/search', 'token', req);
  }

  async listMemories(
    userId: string,
    options?: { agentId?: string; runId?: string; page?: number; pageSize?: number }
  ): Promise<{ results: MemoryItem[]; total: number }> {
    const q = new URLSearchParams({
      user_id: userId,
      page: String(Math.max(1, options?.page ?? 1)),
      page_size: String(Math.min(100, Math.max(1, options?.pageSize ?? 20))),
    });
    if (options?.agentId) q.set('agent_id', options.agentId);
    if (options?.runId) q.set('run_id', options.runId);
    return this.request('GET', `/live/v1/memories?${q.toString()}`, 'token');
  }
}