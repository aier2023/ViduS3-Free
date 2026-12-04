import type { PricingRule, ProviderCapabilities, ViduRegion, VoiceModelProvider } from './types.js';

export const VIDU_HOSTS: Record<ViduRegion, { http: string; ws: string }> = {
  cn: {
    http: 'https://api.vidu.cn',
    ws: 'wss://api.vidu.cn',
  },
  global: {
    http: 'https://api.vidu.com',
    ws: 'wss://api.vidu.com',
  },
};

/**
 * Official Vidu S3 real-time pricing rules (Avatar & Editing unified).
 * 1 credit/second, 1 credit = ¥0.03125 (~¥1.875/min), min 45 credits to start, max 7200s/session.
 */
export const OFFICIAL_PRICING: PricingRule = {
  creditsPerSecond: 1,
  rmbPerCredit: 0.03125,
  minStartCredits: 45,
  voiceCloneCredits: 899,
  freeVoiceClones: 10,
  maxSessionSeconds: 7200,
  autoRenewThresholdSeconds: 7080,
};

export function estimateSessionCost(
  durationSeconds: number,
  pricing: PricingRule = OFFICIAL_PRICING,
  multiplier = 1
): { billedSeconds: number; credits: number; rmb: number } {
  const safeSeconds = Math.max(0, durationSeconds);
  const billedSeconds = Math.ceil(safeSeconds);
  const credits = Math.ceil(billedSeconds * pricing.creditsPerSecond * multiplier);
  const rmb = Number((credits * pricing.rmbPerCredit).toFixed(4));
  return { billedSeconds, credits, rmb };
}

export function canStartSession(availableCredits: number, pricing: PricingRule = OFFICIAL_PRICING): boolean {
  return availableCredits >= pricing.minStartCredits;
}

/**
 * Capability matrix derived from official Vidu S3 documentation.
 * Used by both SDK validation and Desktop UI to disable unsupported controls automatically.
 */
export function getProviderCapabilities(
  region: ViduRegion,
  voiceProvider: VoiceModelProvider
): ProviderCapabilities {
  if (voiceProvider === 'qwen_omni') {
    return {
      region,
      voiceProvider,
      supportsTextMsg: true,
      supportsTextTts: false,
      supportsTextAction: true,
      supportsTextDialog: true,
      supportsVad: true,
      supportsLlmParams: true,
      supportsSessionUpdate: true,
      supportsSessionUpdateVoiceOrLlm: true,
      supportsVoiceClone: true,
      supportsKnowledgeForceSearch: true,
      supportsUserVideoInput: true,
    };
  }

  // voiceProvider === 'doubao'
  const isCn = region === 'cn';
  return {
    region,
    voiceProvider,
    supportsTextMsg: !isCn,
    supportsTextTts: true,
    supportsTextAction: true,
    supportsTextDialog: !isCn,
    supportsVad: !isCn,
    supportsLlmParams: false,
    supportsSessionUpdate: isCn,
    supportsSessionUpdateVoiceOrLlm: false,
    supportsVoiceClone: isCn,
    supportsKnowledgeForceSearch: false,
    supportsUserVideoInput: false,
  };
}