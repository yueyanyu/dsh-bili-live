/**
 * Metadata and validation for the DSH visual settings page.
 *
 * Field labels/descriptions come from the original QQ Agent live plugin's
 * configSchema (runtime/live-config-schema.json). The group layout mirrors the
 * QQ Agent live page, minus settings for QQ, MAA and other integrations that
 * the DSH port does not implement.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'live-config-schema.json'), 'utf8'));

const DSH_FIELDS = {
  botName: {
    type: 'string', label: '直播 Bot 名称', default: '直播助手',
    description: '用于自动回复提示词和 @ 提及识别。默认「直播助手」。',
  },
  personaRoleText: {
    type: 'string', label: '直播人设正文', default: '', multiline: true,
    description: '写入自动回复的 system prompt；留空则不带自定义人设。',
  },
  personaCustomRules: {
    type: 'string', label: '额外发言规则', default: '', multiline: true,
    description: '附在自动回复提示词后面的人设补充规则，建议控制在 600 字内。',
  },
  llmBaseUrl: {
    type: 'string', label: 'OpenAI 兼容接口地址', default: '',
    description: '自动回复/记忆整理使用的接口根地址。有 API Key 且留空时默认 https://api.deepseek.com。',
  },
  llmModel: {
    type: 'string', label: '自动回复模型', default: '',
    description: '例如 deepseek-chat；有 API Key 且留空时默认 deepseek-chat。',
  },
  llmVision: {
    type: 'boolean', label: '回复模型支持图片输入', default: false,
    description: '开启后，「智能判断」截图模式会把当前画面发给回复模型。',
  },
  llmApiKey: {
    type: 'string', label: '模型 API Key', default: '', secret: true,
    description: '只用于插件自己的自动回复和记忆整理；留空表示不修改。也可以用环境变量 BILI_LIVE_LLM_API_KEY / DEEPSEEK_API_KEY。',
  },
};

const FIELD_OVERRIDES = {
  sttPython: {
    label: 'Python 命令',
    description: '需要能 import faster_whisper。保持 python/python3 时，如果 DSH 的插件数据目录里存在 venv，会自动使用该 venv 的 Python。',
  },
  sttModel: {
    label: '本地 ASR 模型',
    description: '列出 DSH 插件数据目录里实际存在的 faster-whisper 模型；切换后需保存并重新加载转写 worker。',
  },
  bilibiliSessdata: {
    label: 'B站 SESSDATA',
    description: '用于弹幕 WebSocket、发弹幕、点赞和原生表情。留空表示不修改已保存的值；建议通过环境变量 BILI_SESSDATA 提供。',
  },
  bilibiliJct: {
    label: 'B站 bili_jct',
    description: '与 SESSDATA 配对，发弹幕时需要。留空表示不修改已保存的值；建议通过环境变量 BILI_JCT 提供。',
  },
  livePersona: {
    label: '直播专用人设名称',
    description: '直播页的人设标签。DSH 版实际使用下面的「直播人设正文」。',
  },
};

const GROUPS = [
  {
    id: 'room', icon: '📡',
    fields: [
      'enabled', 'watchEnabled', 'autoPick', 'searchTerms',
      'scheduleEnabled', 'scheduleTimes', 'autoReconnectMin',
      'autoLikeEnabled', 'autoLikeCount', 'autoLikeDelayMs',
    ],
  },
  {
    id: 'audio', icon: '🎙️',
    fields: [
      'audioOnly', 'audioSegmentSec', 'sttPreRollMs', 'sttSpeechPadMs', 'sttOverlapMs',
      'sentenceSegment', 'streamingStt', 'sttEnabled', 'sttEngine', 'sttDevice', 'sttModel',
      'sttLanguage', 'sttPython', 'semanticEmbedding', 'vadThreshold', 'silenceRms',
      'sttHotwords', 'sttBeamSize', 'speakerEnabled', 'speakerThreshold',
      { action: 'resetVoiceprint' },
      'audioPreprocessEnabled', 'audioHighpassHz', 'audioLowpassHz',
    ],
  },
  {
    id: 'singing', icon: '🎵',
    fields: [
      'singingClassifier', 'singingThreshold', 'musicThreshold', 'singingSpeechMax',
      'lyricSuspectEnabled', 'vocalAuxEnabled', 'singingHoldSec', 'singingExitGraceSec',
      'lyricMusicThreshold', 'lyricDedupEnabled', 'lyricDedupWindowSec',
    ],
  },
  {
    id: 'cheer', icon: '📣',
    fields: ['cheerOnSinging', 'cheerText', 'cheerBiliEmoticon', 'cheerBiliEmoticonName', 'cheerBiliEmoticonMode', 'cheerCooldownSec'],
  },
  {
    id: 'emoticon', icon: '😀',
    fields: [
      'emoticonReplyEnabled', 'emoticonNames', 'emoticonReplyChance',
      'emoticonAllowEmoji', 'emoticonAllowOfficial', 'emoticonAllowUp', 'emoticonAllowRoom',
      'emoticonAllowCollection', 'emoticonSkipRateLimit', 'emoticonTriggerEnabled',
      'emoticonTriggerPairs', 'emoticonTriggerOrder', 'emoticonTriggerGapMs',
    ],
  },
  { id: 'emoticon-semantics', icon: '💡', fields: ['emoticonSemantics'] },
  {
    id: 'reply', icon: '💬',
    fields: [
      'replyEnabled', 'replyIntervalSec', 'replyCooldownSec', 'replyPrefilter',
      'liveReplyDedupeEnabled', 'liveReplyDedupeWindowSec', 'liveReplySimilarityThreshold',
      'maxRepliesPerHour', 'replyQuietHours', 'triggerReplyEnabled', 'atTriggerEnabled',
      'triggerWords', 'triggerMode', 'triggerCooldownSec', 'streamerWeight', 'danmakuWeight',
      'maxContext', 'contextMaxAgeSec', 'contextDecaySec', 'replyTopicCooldownSec',
      'topicDedupThreshold', 'danmakuCandidateMode', 'danmakuWindowSec',
      'danmakuCandidateCount', 'danmakuIgnoreStreamer', 'blockUsers', 'blockPhrases',
    ],
  },
  { id: 'picture', icon: '🖼️', fields: ['frameMode', 'frameIntervalSec', 'maxFrameWidth'] },
  {
    id: 'memory', icon: '🧠',
    fields: [
      'memoryEnabled', 'impressionFlexibility', 'consolidateEnabled', 'consolidateAt',
      'consolidateKeep', 'viewerConsolidateAt', 'viewerConsolidateKeep',
      'ownerQQ', 'ownerBiliUid', 'ownerBiliNames', 'identityMap',
      { action: 'consolidateMemory' },
    ],
  },
  {
    id: 'persona', icon: '🎭',
    fields: ['botName', 'livePersona', 'personaRoleText', 'personaCustomRules'],
  },
  {
    id: 'credentials', icon: '🔐',
    fields: ['bilibiliSessdata', 'bilibiliJct', 'authCheckIntervalSec', 'ffmpegPath'],
  },
  { id: 'llm', icon: '🤖', fields: ['llmBaseUrl', 'llmModel', 'llmVision', 'llmApiKey'] },
];

/** Original settings intentionally not exposed in the DSH page. */
export const HIDDEN_FIELDS = [
  'roomId', 'gameIntegration', 'cheerSticker', 'replyTarget', 'qqTarget',
  'archiveLiveMessages', 'speakerReset', 'consolidateNow',
];

function fieldMeta(key) {
  const base = manifest.fields[key] || {};
  const extra = DSH_FIELDS[key] || {};
  return {
    ...base,
    ...extra,
    ...(FIELD_OVERRIDES[key] || {}),
    key,
    label: FIELD_OVERRIDES[key]?.label || extra.label || base.label || key,
    description: FIELD_OVERRIDES[key]?.description || extra.description || base.description || '',
    default: extra.default !== undefined ? extra.default : manifest.defaults[key],
  };
}

export const FIELD_META = {};
for (const group of GROUPS) {
  for (const entry of group.fields) {
    if (typeof entry === 'string') FIELD_META[entry] = fieldMeta(entry);
  }
}

export const ALLOWED_KEYS = new Set(Object.keys(FIELD_META));
export const SECRET_KEYS = new Set(Object.keys(FIELD_META).filter((key) => FIELD_META[key].secret === true));

/** Schema serialized to the browser. */
export function getUiSchema() {
  return {
    groups: GROUPS.map((group) => ({
      id: group.id,
      icon: group.icon,
      fields: group.fields.map((entry) => (typeof entry === 'string'
        ? { ...FIELD_META[entry] }
        : { action: entry.action })),
    })),
    hiddenFields: HIDDEN_FIELDS,
  };
}

export function defaultsForUi() {
  const out = {};
  for (const [key, meta] of Object.entries(FIELD_META)) out[key] = meta.default;
  return out;
}

/**
 * Validate a patch submitted by the visual settings page.
 * Returns either { ok: true, patch, clearSecrets } or a list of readable errors.
 */
export function validateUiSettings(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: ['请求体必须是 JSON 对象'] };
  }
  const errors = [];
  const patch = {};
  const raw = body.patch && typeof body.patch === 'object' && !Array.isArray(body.patch) ? body.patch : {};
  for (const [key, value] of Object.entries(raw)) {
    const meta = FIELD_META[key];
    if (!meta) {
      errors.push(`不支持在界面修改的字段：${key}`);
      continue;
    }
    if (meta.secret) {
      if (typeof value !== 'string') { errors.push(`${meta.label} 必须是字符串`); continue; }
      const trimmed = value.trim();
      if (!trimmed) continue;
      if (trimmed.length > 20000) { errors.push(`${meta.label} 过长`); continue; }
      patch[key] = trimmed;
      continue;
    }
    if (meta.type === 'boolean') {
      if (typeof value !== 'boolean') errors.push(`${meta.label} 必须是布尔值`);
      else patch[key] = value;
      continue;
    }
    if (meta.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) { errors.push(`${meta.label} 必须是有限数字`); continue; }
      if (meta.min !== undefined && value < meta.min) { errors.push(`${meta.label} 不能小于 ${meta.min}`); continue; }
      if (meta.max !== undefined && value > meta.max) { errors.push(`${meta.label} 不能大于 ${meta.max}`); continue; }
      patch[key] = value;
      continue;
    }
    if (typeof value !== 'string') { errors.push(`${meta.label} 必须是字符串`); continue; }
    if (value.length > 20000) { errors.push(`${meta.label} 过长`); continue; }
    if (meta.type === 'enum' && key !== 'semanticEmbedding' && Array.isArray(meta.values) && !meta.values.includes(value)) {
      errors.push(`${meta.label} 的值不在可选项中：${value}`);
      continue;
    }
    if (key === 'semanticEmbedding' && value !== 'hash' && !/^bge-/i.test(value)) {
      errors.push('读弹幕语义向量 必须是 hash 或以 bge- 开头的本地模型');
      continue;
    }
    patch[key] = value;
  }
  const clearSecrets = [];
  if (body.clearSecrets !== undefined) {
    if (!Array.isArray(body.clearSecrets)) errors.push('clearSecrets 必须是数组');
    else {
      for (const key of body.clearSecrets) {
        if (typeof key !== 'string' || !SECRET_KEYS.has(key)) errors.push(`不能清除的凭证字段：${key}`);
        else clearSecrets.push(key);
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, patch, clearSecrets };
}
