/**
 * Host HTTP endpoints used only by the bundled DSH settings page.
 *
 * The page talks to these same-origin routes. They sit behind DSH's own web
 * server authentication (the default `required` policy) and every mutation
 * additionally requires a JSON body and the X-Bili-Live-Request marker.
 */
import fs from 'node:fs';
import { getStatus, providers, __internals } from '../plugins/bili-live/index.js';
import { getEffectiveConfig, getStoredConfig, setStoredConfig } from './store.js';
import { getLlmConfig } from './config.js';
import {
  FIELD_META, ALLOWED_KEYS, SECRET_KEYS,
  getUiSchema, defaultsForUi, validateUiSettings,
} from './live-ui.js';

const VERSION = (() => {
  try { return JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version; } catch { return ''; }
})();
const UI_SCHEMA = getUiSchema();
const MAX_BODY = 262144;

function asTrimmed(value) { return String(value ?? '').trim(); }

export function buildUiValues() {
  const effective = getEffectiveConfig();
  const values = {};
  for (const key of ALLOWED_KEYS) {
    const meta = FIELD_META[key];
    let value = effective[key];
    if (value === undefined || value === null) value = meta.default;
    values[key] = meta.secret ? '' : value;
  }
  return values;
}

function buildSecretStatus() {
  const effective = getEffectiveConfig();
  const llm = getLlmConfig();
  return {
    bilibiliSessdata: {
      configured: Boolean(asTrimmed(effective.bilibiliSessdata)),
      env: Boolean(asTrimmed(process.env.BILI_SESSDATA)),
    },
    bilibiliJct: {
      configured: Boolean(asTrimmed(effective.bilibiliJct)),
      env: Boolean(asTrimmed(process.env.BILI_JCT)),
    },
    llmApiKey: {
      configured: Boolean(llm.apiKey),
      env: Boolean(asTrimmed(process.env.BILI_LIVE_LLM_API_KEY) || asTrimmed(process.env.DEEPSEEK_API_KEY)),
    },
  };
}

function buildDynamicOptions(values) {
  let stt = [];
  let embed = [];
  try { stt = __internals.installedSttModels() || []; } catch { /* worker options are best-effort */ }
  try { embed = __internals.installedEmbeddingModels() || []; } catch { /* ignore */ }
  const sttOptions = stt.map((item) => ({ value: String(item.id), label: String(item.label || item.id) }));
  const currentModel = asTrimmed(values.sttModel);
  if (currentModel && !sttOptions.some((item) => item.value === currentModel)) {
    sttOptions.unshift({ value: currentModel, label: `${currentModel}（未在本地模型目录找到）` });
  }
  const embedOptions = [{ value: 'hash', label: '本地哈希向量（轻量）' }];
  for (const item of embed) embedOptions.push({ value: String(item.id), label: String(item.label || item.id) });
  const currentEmbed = asTrimmed(values.semanticEmbedding);
  if (currentEmbed && !embedOptions.some((item) => item.value === currentEmbed)) {
    embedOptions.push({ value: currentEmbed, label: currentEmbed });
  }
  return { sttModel: sttOptions, semanticEmbedding: embedOptions };
}

/** A compact, serializable status snapshot for the settings page. */
export function buildUiStatus() {
  const st = getStatus();
  const auth = st.auth || {};
  return {
    active: Boolean(st.active),
    supervisor: Boolean(st.supervisor),
    watchEnabled: Boolean(st.watchEnabled),
    startedAt: st.startedAt || 0,
    profileRoomId: st.profileRoomId || '',
    room: st.room ? {
      roomId: String(st.room.roomId || ''),
      shortId: String(st.room.shortId || ''),
      uid: String(st.room.uid || ''),
      title: String(st.room.title || ''),
      uname: String(st.room.uname || ''),
      liveStatus: Number(st.room.liveStatus || 0),
    } : null,
    wsConnected: Boolean(st.wsConnected),
    wsDownAt: st.wsDownAt || 0,
    wsReconnectPending: Boolean(st.wsReconnectPending),
    danmaku: Number(st.danmaku) || 0,
    transcripts: Number(st.transcripts) || 0,
    latestFrameAt: st.latestFrameAt || 0,
    frameMode: st.frameMode || '',
    frameCaptures: Number(st.frameCaptures) || 0,
    frameCalls: Number(st.frameCalls) || 0,
    frameFailures: Number(st.frameFailures) || 0,
    sttWorker: Boolean(st.sttWorker),
    sttWorkerStarting: Boolean(st.sttWorkerStarting),
    sttLastError: st.sttLastError || '',
    lastError: st.lastError || '',
    audioStreamReady: Boolean(st.audioStreamReady),
    videoStreamReady: Boolean(st.videoStreamReady),
    audioStreaming: Boolean(st.audioStreaming),
    audioBytes: Number(st.audioBytes) || 0,
    audioLastAt: st.audioLastAt || 0,
    audioClass: st.audioClass ? {
      speech: Number(st.audioClass.speech) || 0,
      singing: Number(st.audioClass.singing) || 0,
      music: Number(st.audioClass.music) || 0,
    } : null,
    audioClassAt: st.audioClassAt || 0,
    singing: Boolean(st.singing),
    singingReason: st.singingReason || '',
    classifierReady: st.classifierReady ?? null,
    speakerReady: st.speakerReady ?? null,
    replyCount: Number(st.replyCount) || 0,
    lastReplyAt: st.lastReplyAt || 0,
    replyStats: st.replyStats || {},
    scheduledWatch: Boolean(st.scheduledWatch),
    scheduleTimes: Array.isArray(st.scheduleTimes) ? st.scheduleTimes : [],
    memory: st.memory ? {
      visits: Number(st.memory.visits) || 0,
      name: String(st.memory.name || ''),
      summary: String(st.memory.summary || ''),
      impression: String(st.memory.impression || ''),
      archivedCount: Number(st.memory.archivedCount) || 0,
    } : null,
    auth: {
      configured: Boolean(auth.configured),
      ok: auth.ok ?? null,
      message: String(auth.message || ''),
      uname: String(auth.uname || ''),
      uid: String(auth.uid || ''),
      daysLeft: auth.daysLeft ?? null,
      canSend: Boolean(auth.canSend),
    },
  };
}

export function buildUiState() {
  const values = buildUiValues();
  return {
    ok: true,
    version: VERSION,
    schema: UI_SCHEMA,
    values,
    secrets: buildSecretStatus(),
    status: buildUiStatus(),
    rooms: providers['bili-live.rooms']() || [],
    options: buildDynamicOptions(values),
    updatedAt: Date.now(),
  };
}

function sendJson(response, status, payload) {
  if (response.headersSent) { try { response.end(); } catch { /* ignore */ } return; }
  let body;
  try { body = JSON.stringify(payload); } catch { body = JSON.stringify({ ok: false, error: '响应序列化失败' }); status = 500; }
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function readJsonBody(request, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { tooLarge = true; return; }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) return reject(Object.assign(new Error(`请求体超过 ${limit} 字节`), { status: 413 }));
      if (!size) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('请求体不是有效的 JSON'), { status: 400 })); }
    });
    request.on('error', (error) => reject(Object.assign(error, { status: 400 })));
  });
}

function requireLocalUiRequest(request) {
  if (String(request.headers['x-bili-live-request'] || '') !== '1') return false;
  return /^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''));
}

/**
 * Create the Node request handler. `operations` are the same Host operations
 * the agent tools call, so UI and agent actions share their behavior.
 */
export function createUiHandler(operations) {
  return async (request, response) => {
    let url;
    try { url = new URL(request.url || '/', 'http://bili-live.local'); }
    catch { sendJson(response, 400, { ok: false, error: '无效 URL' }); return; }
    const route = url.pathname.startsWith('/bili-live/api/')
      ? url.pathname.slice('/bili-live/api/'.length)
      : '';
    try {
      if (route === 'state' || route === 'status') {
        if (request.method !== 'GET') {
          response.writeHead(405, { allow: 'GET' });
          response.end();
          return;
        }
        if (route === 'state') sendJson(response, 200, buildUiState());
        else sendJson(response, 200, { ok: true, status: buildUiStatus(), rooms: providers['bili-live.rooms']() || [], updatedAt: Date.now() });
        return;
      }
      if (route !== 'settings' && route !== 'action') {
        sendJson(response, 404, { ok: false, error: '未知的 bili-live 接口' });
        return;
      }
      if (request.method !== 'POST') {
        response.writeHead(405, { allow: 'POST' });
        response.end();
        return;
      }
      if (!requireLocalUiRequest(request)) {
        sendJson(response, 415, { ok: false, error: '只接受来自 bili-live 设置页的 JSON 请求' });
        return;
      }
      const body = await readJsonBody(request);

      if (route === 'settings') {
        const checked = validateUiSettings(body);
        if (!checked.ok) {
          sendJson(response, 400, { ok: false, error: checked.errors.join('；'), errors: checked.errors });
          return;
        }
        const before = getStoredConfig();
        const changed = Object.keys(checked.patch).filter((key) => before[key] !== checked.patch[key]);
        const cleared = checked.clearSecrets.filter((key) => String(before[key] || '') !== '');
        if (!changed.length && !cleared.length) {
          sendJson(response, 200, { ok: true, message: '没有需要保存的更改。', state: buildUiState() });
          return;
        }
        const update = { ...checked.patch };
        for (const key of checked.clearSecrets) update[key] = '';
        // DSH intentionally has no QQ target, MAA integration or QQ chat archive.
        // Persisting these invariants keeps an older imported config from taking
        // those branches after a UI save.
        update.replyTarget = 'B站弹幕';
        update.gameIntegration = false;
        update.archiveLiveMessages = false;
        const desiredWatch = (checked.patch.watchEnabled !== undefined
          ? checked.patch.watchEnabled === true
          : before.watchEnabled === true)
          && (checked.patch.enabled !== undefined ? checked.patch.enabled !== false : before.enabled !== false);
        setStoredConfig(update);
        try {
          operations.restartWatcher();
          if (desiredWatch) {
            if (!getStatus().active) await operations.startWatching().catch(() => {});
          } else {
            operations.stopWatching();
          }
          const status = getStatus();
          sendJson(response, 200, {
            ok: true,
            message: status.active ? '设置已保存并应用到正在运行的直播。' : '设置已保存并重新加载直播运行时。',
            state: buildUiState(),
          });
        } catch (error) {
          sendJson(response, 500, { ok: false, error: `设置已保存，但重启直播运行时失败：${error?.message ?? error}`, state: buildUiState() });
        }
        return;
      }

      // POST /bili-live/api/action
      const action = String(body?.action || '').trim();
      let result;
      if (action === 'start') result = await operations.startWatching(String(body?.roomId || '').trim());
      else if (action === 'stop') result = operations.stopWatching();
      else if (action === 'resetVoiceprint') {
        const ok = Boolean(providers['bili-live.reset-voiceprint']());
        result = { ok, message: ok ? '已重置当前直播间的主播声纹，下一段语音会重新登记。' : '当前没有可重置的直播间声纹。' };
      } else if (action === 'consolidateMemory') {
        const r = await providers['bili-live.consolidate']({ all: true });
        if (r && r.ok === false) result = { ok: false, message: `整理直播记忆失败：${r.error || '未知错误'}` };
        else result = { ok: true, message: '直播记忆整理已执行。', detail: r || null };
      } else if (action === 'reload') {
        const beforeReload = getEffectiveConfig();
        const desiredWatch = beforeReload.watchEnabled === true && beforeReload.enabled !== false;
        operations.restartWatcher();
        if (desiredWatch) {
          if (!getStatus().active) await operations.startWatching().catch(() => {});
        } else {
          operations.stopWatching();
        }
        result = { ok: true, message: '已重新加载直播运行时。' };
      } else if (action === 'refresh') {
        result = { ok: true, message: '' };
      } else {
        sendJson(response, 400, { ok: false, error: `未知操作：${action || '(空)'}` });
        return;
      }
      sendJson(response, 200, { ...result, state: buildUiState() });
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      operations.log?.(`[bili-live ui api] ${error?.stack || error}`);
      sendJson(response, status, { ok: false, error: String(error?.message ?? error) });
    }
  };
}

/** Register the routes only when the optional DSH web server is composed. */
export function registerUiApi(ctx, operations) {
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const disposers = [];
      try {
        const handler = createUiHandler(operations);
        for (const route of ['state', 'status', 'settings', 'action']) {
          disposers.push(webCtx.webServer.register({
            kind: 'exact',
            path: `/bili-live/api/${route}`,
            auth: 'required',
            handler,
          }));
        }
      } catch (error) {
        for (const dispose of disposers) { try { dispose(); } catch { /* ignore */ } }
        operations.log?.(`[bili-live] 注册设置页接口失败：${error?.message ?? error}`);
        throw error;
      }
      return () => {
        for (const dispose of disposers) {
          try { if (typeof dispose === 'function') dispose(); else if (dispose && typeof dispose.dispose === 'function') dispose.dispose(); }
          catch { /* already disposed with the server */ }
        }
      };
    }, 'bili-live: settings page HTTP API');
  });
}
