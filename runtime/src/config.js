/**
 * Compatibility facade for the imports inside the ported bili-live runtime.
 * The original expected QQ Agent's core config module; this supplies the same
 * small surface from DSH's private config store.
 */
import { getEffectiveConfig, getSeedConfig, DATA_DIR } from './store.js';

export { DATA_DIR };

function boolEnv(value) {
  return ['1', 'true', 'yes', 'on'].includes(String(value || '').trim().toLowerCase());
}

/** Resolve the OpenAI-compatible endpoint used only for the plugin's own optional replies. */
export function getLlmConfig() {
  const s = getEffectiveConfig();
  const envKey = String(process.env.BILI_LIVE_LLM_API_KEY || '').trim();
  const fallbackKey = String(process.env.DEEPSEEK_API_KEY || '').trim();
  const apiKey = envKey || fallbackKey || String(s.llmApiKey || '').trim();
  const baseUrl = String(
    process.env.BILI_LIVE_LLM_BASE_URL
    || s.llmBaseUrl
    || (apiKey ? 'https://api.deepseek.com' : '')
  ).trim().replace(/\/+$/, '');
  const model = String(
    process.env.BILI_LIVE_LLM_MODEL
    || s.llmModel
    || (baseUrl && apiKey ? 'deepseek-chat' : '')
  ).trim();
  const vision = process.env.BILI_LIVE_LLM_VISION
    ? boolEnv(process.env.BILI_LIVE_LLM_VISION)
    : s.llmVision === true;
  return { baseUrl, apiKey, model, vision };
}

/**
 * The ported runtime calls `getConfig()` in several places: LLM endpoint
 * checks, persona text, Bilibili credentials, and owner identity. Keep those
 * expectations together here.
 */
export function getConfig() {
  const s = getEffectiveConfig();
  const llm = getLlmConfig();
  const personaText = String(s.personaRoleText || '');
  const livePersona = String(s.livePersona || '').trim();
  return {
    seedConfig: getSeedConfig(),
    api: {
      provider: 'dsh',
      baseUrl: llm.baseUrl,
      apiKey: llm.apiKey,
      model: llm.model,
      vision: llm.vision,
    },
    persona: {
      botName: String(s.botName || '直播助手'),
      roleText: personaText,
      customRules: String(s.personaCustomRules || ''),
    },
    customPersonas: livePersona && personaText ? [{ name: livePersona, text: personaText }] : [],
    skills: {
      'bili-live': s,
      'bili-browse': {
        bilibiliSessdata: s.bilibiliSessdata || '',
        bilibiliJct: s.bilibiliJct || '',
      },
      'owner-identity': { ids: s.ownerQQ || '' },
    },
    snowluma: {},
  };
}
