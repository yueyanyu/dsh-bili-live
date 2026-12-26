/**
 * Minimal OpenAI-compatible Chat Completions client for the plugin's optional
 * background reply/memory features. It is independent from the DSH session LLM
 * so a watcher never adds hidden model requests to a user's conversation.
 */
import { getLlmConfig } from './config.js';

function joinUrl(base, suffix) {
  return `${String(base).replace(/\/+$/, '')}${suffix}`;
}

function asErrorMessage(status, text) {
  const preview = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  return `模型 API 返回 HTTP ${status}${preview ? `：${preview}` : ''}`;
}

export async function chatCompletion({
  messages,
  tools = null,
  toolChoice = 'auto',
  temperature = null,
  signal = null,
  overrides = null,
  maxTokens = 0,
}) {
  const configured = getLlmConfig();
  const baseUrl = String(overrides?.baseUrl || configured.baseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = String(overrides?.apiKey || configured.apiKey || '').trim();
  const model = String(overrides?.model || configured.model || '').trim();
  if (!baseUrl || !model) {
    throw new Error('未配置直播回复模型：请设置 BILI_LIVE_LLM_MODEL 与 BILI_LIVE_LLM_BASE_URL，或配置 DEEPSEEK_API_KEY。');
  }

  const body = { model, messages, stream: false };
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
    if (toolChoice !== undefined) body.tool_choice = toolChoice;
  }
  if (temperature !== null && temperature !== undefined && Number.isFinite(Number(temperature))) {
    body.temperature = Number(temperature);
  }
  const max = Number(maxTokens) || 0;
  if (max > 0) body.max_tokens = Math.floor(max);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('模型请求超时')), 180000);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason ?? new Error('aborted'));
    else signal.addEventListener('abort', () => controller.abort(signal.reason ?? new Error('aborted')), { once: true });
  }

  let response;
  let rawText = '';
  try {
    response = await fetch(joinUrl(baseUrl, '/chat/completions'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    rawText = await response.text();
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted');
    if (error?.name === 'AbortError') throw new Error('模型请求超时（180000ms）');
    throw new Error(`模型请求失败：${error?.cause?.message ?? error?.message ?? error}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) throw new Error(asErrorMessage(response.status, rawText));

  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    const preview = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    throw new Error(`模型 API 返回了无法解析的 JSON${preview ? `：${preview}` : ''}`);
  }
  const choice = data?.choices?.[0];
  if (!choice) throw new Error(`模型 API 响应缺少 choices：${JSON.stringify(data).slice(0, 300)}`);

  return {
    message: choice.message ?? {},
    finishReason: choice.finish_reason ?? null,
    usage: data.usage ?? null,
    model: data.model ?? model,
    raw: data,
  };
}
