export type ViduRegion = 'cn' | 'global';
export type ViduProductMode = 'avatar' | 'editing';
export type RtcProvider = 'artc' | 'trtc' | 'agora' | 'volcengine';
export type VoiceModelProvider = 'qwen_omni' | 'doubao';
export type AvatarResolution = '720p' | '1080p' | '2k';
export type EditingResolution = '720p' | '1080p';
export type CallMode = 'video' | 'audio';
export type ModerationLevel = 'strict' | 'lenient' | 'disabled';

export type LiveStatus = 'waiting' | 'prepared' | 'on_live' | 'ending' | 'ended';

export interface ViduClientConfig {
  region: ViduRegion;
  /** BYOK mode: user's own vda_xxx key */
  apiKey?: string;
  /** Managed proxy mode: our Cloudflare gateway URL (e.g. https://api.vidus3.example.com/proxy/vidu) */
  proxyBaseUrl?: string;
  /** Managed proxy mode: user's license/session Bearer token */
  proxyToken?: string;
  /** Optional custom fetch implementation (for tests or Electron main) */
  fetchImpl?: typeof fetch;
}

export interface AvatarConfig {
  persona: string;
  id?: string;
  image_uri?: string;
  voice?: string;
  greeting_disabled?: boolean;
  greeting_instruction?: string;
  farewell_enabled?: boolean;
  persona_enhance?: boolean;
}

export interface VadConfig {
  type?: 'server' | 'semantic';
  threshold?: number;
  silence_duration_ms?: number;
  idle_timeout_ms?: number;
}

export interface IdleMotionItem {
  content: string;
  name?: string;
  weight?: number;
  description?: string;
}

export interface IdleMotionConfig {
  enabled?: boolean;
  source?: 'default' | 'custom' | 'mixed';
  recommend?: 'random' | 'intelligent';
  motions?: IdleMotionItem[];
  scheduling?: {
    motion_interval?: number;
    rest_after_motion?: number;
  };
}

export interface ActionMatchConfig {
  enabled?: boolean;
  library_id?: string;
}

export interface LlmConfig {
  temperature?: number;
  top_p?: number;
  top_k?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  seed?: number;
  max_tokens?: number;
}

export interface KnowledgeRetrievalConfig {
  enabled?: boolean;
  provider?: 'self' | 'vidu';
  endpoint?: string;
  authorization?: string;
  timeout_ms?: number;
  tool_instruction?: string;
  knowledge_base_id?: string;
  force_search?: boolean;
}

export interface MemoryRetrievalConfig {
  enabled?: boolean;
  provider?: 'self' | 'vidu';
  endpoint?: string;
  authorization?: string;
  timeout_ms?: number;
  tool_instruction?: string;
  user_id?: string;
  agent_id?: string;
  enable_write?: boolean;
}

export interface CreateAvatarSessionRequest {
  model?: 'vidu-s3';
  resolution?: AvatarResolution;
  call_mode?: CallMode;
  avatar: AvatarConfig;
  rtc?: { provider?: RtcProvider };
  voice_model?: { provider?: VoiceModelProvider };
  audio?: { enable_transcription?: boolean };
  vad?: VadConfig;
  idle_motion?: IdleMotionConfig;
  action?: ActionMatchConfig;
  llm?: LlmConfig;
  knowledge_retrieval?: KnowledgeRetrievalConfig;
  memory_retrieval?: MemoryRetrievalConfig;
  enable_recording?: boolean;
  idle_timeout_seconds?: number;
}

export interface LiveSessionInfo {
  id: string;
  status: LiveStatus;
  model?: string;
  call_mode?: CallMode;
  resolution?: string;
  created_at?: number;
  start_time?: number;
  end_time?: number;
  trace_id?: string;
  billed_seconds?: number;
  credits_cost?: number;
  close_reason?: string;
  voice_model?: { provider?: VoiceModelProvider };
}

export interface RtcJoinInfo {
  provider: RtcProvider;
  app_id?: string;
  channel_id?: string;
  room_id?: string;
  user_id?: string;
  token?: string;
  token_expire_at?: number | string;
  timestamp?: number | string;
  nonce?: string;
  gslb?: string[];
  [key: string]: unknown;
}

export interface CreateAvatarSessionResponse {
  live: LiveSessionInfo;
  client_secret: string;
  rtc: RtcJoinInfo;
  ignored_params?: string[];
}

export interface CustomerRtcConfig {
  provider: RtcProvider;
  app_id?: string;
  channel_id?: string;
  sub_user_id: string;
  user_id: string;
  token: string;
  agora_int_uid?: number;
}

export interface CreateEditingSessionRequest {
  model: 'vidu-s3';
  prompt: string;
  images?: string[];
  enhance?: boolean;
  resolution?: EditingResolution;
  moderation?: ModerationLevel;
  managed_rtc?: { provider: RtcProvider };
  customer_rtc?: CustomerRtcConfig;
  rtmp_urls?: string[];
}

export interface CreateEditingSessionResponse {
  live: LiveSessionInfo;
  client_secret: string;
  rtc?: RtcJoinInfo;
  render_uid?: string;
}

export interface RecaptionRequest {
  live_type?: 'editing';
  model?: 'vidu-s3';
  scene?: 'editing';
  prompt: string;
  images?: string[];
  moderation?: ModerationLevel;
}

export interface RecaptionResponse {
  prompt: string;
}

export interface LiveRecordingResponse {
  recording: {
    enabled: boolean;
    status?: string;
    download_url?: string;
    error_code?: string;
    error_msg?: string;
  };
}

export interface AvatarAsset {
  id: string;
  image_uri: string;
  name?: string;
  status: 'created' | 'processing' | 'success' | 'failed';
  created_at?: number;
  updated_at?: number;
}

export interface CloneVoiceRequest {
  audio_url: string;
  voice: string;
  text?: string;
  language?: string;
  provider?: VoiceModelProvider;
}

export type ActionType =
  | 'composite_poses'
  | 'expressions'
  | 'head_poses'
  | 'hand_poses'
  | 'leg_poses';

export interface ActionLibrary {
  id: string;
  name: string;
  description?: string;
  action_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ActionItem {
  id: string;
  action_library_id: string;
  name: string;
  action_type?: ActionType;
  trigger?: string;
  description: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateActionRequest {
  name: string;
  action_type?: ActionType;
  trigger?: string;
  description: string;
}

export interface UpdateActionRequest {
  name?: string;
  action_type?: ActionType;
  trigger?: string;
  description?: string;
}

export interface KnowledgeBase {
  id: string;
  name?: string;
  status?: string;
  error_msg?: string;
  created_at?: string;
  updated_at?: string;
}

export interface KnowledgeDocument {
  id: string;
  knowledge_base_id: string;
  file_uri: string;
  name?: string;
  status?: string;
  error_msg?: string;
  created_at?: string;
  updated_at?: string;
}

export interface MemoryItem {
  id: string;
  memory: string;
  user_id: string;
  agent_id?: string;
  run_id?: string;
  metadata?: Record<string, unknown>;
  created_at?: string | null;
  updated_at?: string | null;
  score?: number;
}

export interface CreateMemoryRequest {
  user_id: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  agent_id?: string;
  run_id?: string;
  metadata?: Record<string, unknown>;
}

export interface SearchMemoryRequest {
  user_id: string;
  query: string;
  agent_id?: string;
  run_id?: string;
  filters?: Record<string, unknown>;
  limit?: number;
}

export interface PromptOperationImage {
  image_uri: string;
  image_id: string;
  kind?: 'object' | 'garment' | 'background';
  user_text?: string;
}

export interface SessionUpdatePayload {
  avatar?: Partial<Pick<AvatarConfig, 'voice' | 'persona'>>;
  vad?: VadConfig;
  knowledge_retrieval?: KnowledgeRetrievalConfig;
  memory_retrieval?: MemoryRetrievalConfig;
  llm?: LlmConfig;
}

export interface SwitchAvatarPayload {
  switch_videos: string[];
  avatar_id?: string;
  switch_on_ready?: boolean;
}

export interface EditingUpdatePayload {
  prompt: string;
  images?: string[];
  enhance?: boolean;
}

export interface SignalEnvelope<T = Record<string, unknown>> {
  type: number;
  live_id: string;
  conn_id?: string;
  seq_id?: number;
  user_id?: string;
  payload?: T;
}

export interface CommandResultEvent {
  live_id: string;
  conn_id?: string;
  seq_id?: number;
  source: 'prompt_operation' | 'baseline_reset' | 'switch_avatar' | 'session_update' | 'text_action' | 'editing' | string;
  success?: boolean;
  status?: 'preparing' | 'running' | 'finished';
  code?: string;
  message?: string;
  msg_id?: string;
}

export interface PricingRule {
  creditsPerSecond: number;
  rmbPerCredit: number;
  minStartCredits: number;
  voiceCloneCredits: number;
  freeVoiceClones: number;
  maxSessionSeconds: number;
  autoRenewThresholdSeconds: number;
}

export interface ProviderCapabilities {
  region: ViduRegion;
  voiceProvider: VoiceModelProvider;
  supportsTextMsg: boolean;
  supportsTextTts: boolean;
  supportsTextAction: boolean;
  supportsTextDialog: boolean;
  supportsVad: boolean;
  supportsLlmParams: boolean;
  supportsSessionUpdate: boolean;
  supportsSessionUpdateVoiceOrLlm: boolean;
  supportsVoiceClone: boolean;
  supportsKnowledgeForceSearch: boolean;
  supportsUserVideoInput: boolean;
}