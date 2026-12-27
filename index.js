/**
 * DeepSeek Harness bundle entry for the Bilibili live watcher.
 *
 * The watcher itself is a port of the QQ Agent `bili-live` plugin. This file
 * adapts that runtime to DSH's Host plugin contract:
 *   - registers its tools with `ctx.tools.register()`;
 *   - keeps plugin state in DSH_HOME instead of QQ Agent's data directory;
 *   - exposes a small compatibility API for settings, LLM calls, and stores;
 *   - activates and disposes the watcher through `ctx.effect()`.
 *
 * It intentionally does not import any @deepseek-ai package, so the bundle has
 * no peer dependency on a particular DSH release and can be installed straight
 * from GitHub.
 */
import fs from 'node:fs';
import path from 'node:path';
import { setup, activate, deactivate, getStatus, __internals } from './runtime/plugins/bili-live/index.js';
import {
  initializeStore,
  getStoredConfig,
  setStoredConfig,
  getEffectiveConfig,
  PLUGIN_DATA_DIR,
} from './runtime/src/store.js';
import { getLlmConfig } from './runtime/src/config.js';
import { registerUiApi } from './runtime/src/ui-api.js';

const FRAMES_DIR = path.join(PLUGIN_DATA_DIR, 'frames');
const TOOL_PREFIX = 'bili_live_';
const MAX_FRAME_FILES = 24;

/** Tools are visible only when the tool registry is mounted. */
export const inject = ['tools'];

function log(ctx, level, args) {
  const logger = ctx?.logger;
  const fn = logger?.[level];
  if (typeof fn === 'function') {
    try {
      fn.apply(logger, args);
      return;
    } catch { /* fall through to console */ }
  }
  const output = level === 'error' || level === 'warn' ? console.error : console.log;
  output(`[bili-live]`, ...args);
}

function pruneFrames() {
  try {
    const entries = fs.readdirSync(FRAMES_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^live-.*\.(png|jpe?g|webp)$/i.test(entry.name))
      .map((entry) => {
        const file = path.join(FRAMES_DIR, entry.name);
        let mtime = 0;
        try { mtime = fs.statSync(file).mtimeMs; } catch { /* ignore */ }
        return { file, mtime };
      })
      .sort((a, b) => b.mtime - a.mtime);
    for (const stale of entries.slice(MAX_FRAME_FILES)) {
      try { fs.unlinkSync(stale.file); } catch { /* ignore */ }
    }
  } catch { /* no frame directory yet */ }
}

/** Save a data: URL image so the DSH session can name a real file path. */
function saveFrameDataUrl(url) {
  const match = /^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/i.exec(String(url || '').trim());
  if (!match) return '';
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const file = path.join(FRAMES_DIR, `live-${Date.now()}.${ext}`);
  try {
    fs.mkdirSync(FRAMES_DIR, { recursive: true });
    fs.writeFileSync(file, Buffer.from(match[2], 'base64'));
    pruneFrames();
    return file;
  } catch {
    return '';
  }
}

/**
 * Legacy QQ Agent tools return { content: string | ContentPart[], isError? }.
 * DSH tools return a canonical JSON value; render to text and replace image
 * data URLs with on-disk paths because this Host bundle has no attachment
 * service dependency.
 */
function convertLegacyResult(result) {
  const content = result?.content;
  const lines = [];
  const images = [];
  if (typeof content === 'string') {
    lines.push(content);
  } else if (Array.isArray(content)) {
    for (const part of content) {
      if (typeof part === 'string') {
        lines.push(part);
      } else if (part?.type === 'text' && part.text) {
        lines.push(String(part.text));
      } else if (part?.type === 'image_url') {
        const url = part?.image_url?.url || part?.url;
        const saved = saveFrameDataUrl(url);
        if (saved) images.push(saved);
        else if (url && !String(url).startsWith('data:')) images.push(String(url));
      }
    }
  } else if (content !== undefined && content !== null) {
    lines.push(typeof content === 'object' ? JSON.stringify(content) : String(content));
  }
  if (images.length) {
    lines.push(images.map((image) => `[直播画面截图：${image}]`).join('\n'));
  }
  return { text: lines.filter(Boolean).join('\n'), images, isError: result?.isError === true };
}

/** Append runtime diagnostics the original QQ Agent status tool expected its GUI to show. */
function statusDiagnostics() {
  const status = getStatus();
  const fmt = (ts) => (ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '无');
  const lines = [
    `观看状态：${status.active ? '观看中' : '未观看'}｜弹幕 WebSocket：${status.wsConnected ? '已连接' : '未连接'}`,
    status.lastError ? `最近错误：${status.lastError}` : '',
    status.sttLastError ? `转写错误：${status.sttLastError}` : '',
    `转写 worker：${status.sttWorker ? '已启动' : '未启动'}｜已接收音频 ${status.audioBytes || 0} 字节｜最近音频 ${fmt(status.audioLastAt)}`,
    status.audioClass ? `音频分类：speech=${status.audioClass.speech} singing=${status.audioClass.singing} music=${status.audioClass.music}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

function makeTextDefinition({ name, description, parameters, execute }) {
  return {
    name,
    description,
    parameters: parameters && typeof parameters === 'object'
      ? parameters
      : { type: 'object', properties: {} },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : String(value) }],
    },
    async execute(args, exec) {
      if (exec?.signal?.aborted) throw exec.signal.reason ?? new Error('aborted');
      return String(await execute(args ?? {}, exec));
    },
  };
}

function registerLegacyTool(ctx, disposers, definition) {
  const id = String(definition?.id || '').trim();
  if (!id) return;
  const name = `${TOOL_PREFIX}${id}`;
  const tool = makeTextDefinition({
    name,
    description: String(definition.description || definition.name || name),
    parameters: definition.parameters,
    async execute(args) {
      const result = await definition.execute({}, args);
      const converted = convertLegacyResult(result);
      if (converted.isError) throw new Error(converted.text || `${name} 调用失败`);
      let text = converted.text || '（无返回）';
      if (id === 'status') {
        try { text += `\n${statusDiagnostics()}`; } catch { /* diagnostics must not hide the base result */ }
      }
      return text;
    },
  });
  try {
    const dispose = ctx.tools.register(tool);
    if (typeof dispose === 'function') disposers.push(dispose);
  } catch (error) {
    log(ctx, 'warn', [`注册工具 ${name} 失败：${error?.message ?? error}`]);
  }
}

/** Shared by the bili_live_start tool and the visual settings page. */
async function startWatching(roomIdArg = '') {
  const s = getStoredConfig();
  if (s.enabled === false) {
    throw new Error('直播插件总开关 enabled=false，请先在插件配置中开启。');
  }
  const roomId = String(roomIdArg || '').trim();
  const previousWatch = s.watchEnabled === true;
  if (roomId) {
    if (!/^\d+$/.test(roomId)) {
      throw new Error('roomId 必须是数字房间号；按标题切换请先用 bili_live_switch_room。');
    }
    setStoredConfig({ watchEnabled: true });
    const switched = await __internals.switchRoom(roomId, { expectedRevision: null });
    if (!switched?.ok) {
      setStoredConfig({ watchEnabled: previousWatch });
      throw new Error(`切换直播间失败：${switched?.error || '未知错误'}`);
    }
  } else {
    setStoredConfig({ watchEnabled: true });
  }
  // A room profile includes watchEnabled. switchRoom(), or a first start()
  // that loads an existing room profile, can therefore put watchEnabled
  // back to false. Set it after those steps, and if the first start returned
  // before the profile was initialized, try once more now that it is.
  if (!getStatus().active) {
    setStoredConfig({ watchEnabled: true });
    await __internals.start();
  }
  if (!getStatus().active) {
    setStoredConfig({ watchEnabled: true });
    await __internals.start();
  }
  const status = getStatus();
  const room = status.room;
  if (!status.active) {
    return {
      ok: false,
      message: `已请求开始看直播，但当前未连接${status.lastError ? `：${status.lastError}` : '。'}`,
    };
  }
  return {
    ok: true,
    message: `已开始看直播${room?.roomId ? `：${room.title || room.roomId}（房间 ${room.roomId}，主播 ${room.uname || '未知'}）` : ''}。`,
  };
}

/** Shared by the bili_live_stop tool and the visual settings page. */
function stopWatching() {
  setStoredConfig({ watchEnabled: false });
  __internals.stop();
  return {
    ok: true,
    message: '已停止看直播；房间设置和记忆仍保留。如果启用了定时进入（scheduleEnabled），到点后仍会重新开始。',
  };
}

/** Lightweight runtime restart used after saving settings from the UI. */
function restartWatcher() {
  deactivate();
  activate();
}

function registerStartStopTools(ctx, disposers) {
  const startTool = makeTextDefinition({
    name: 'bili_live_start',
    description: 'Start watching a Bilibili live room from the DSH host. Use when the user asks to start watching, enter a room, or resume the live watcher. Optionally switches to a specific numeric room first; otherwise uses the configured room or auto-picks one.',
    parameters: {
      type: 'object',
      properties: {
        roomId: {
          type: 'string',
          description: 'Bilibili live room number, for example 5440. Omit to use the configured room or auto-pick.',
        },
      },
    },
    async execute(args) {
      return (await startWatching(args.roomId)).message;
    },
  });

  const stopTool = makeTextDefinition({
    name: 'bili_live_stop',
    description: 'Stop the Bilibili live watcher while keeping its settings and memories. Use when the user asks to stop watching or leave the live room.',
    parameters: { type: 'object', properties: {} },
    async execute() {
      return stopWatching().message;
    },
  });

  for (const tool of [startTool, stopTool]) {
    try {
      const dispose = ctx.tools.register(tool);
      if (typeof dispose === 'function') disposers.push(dispose);
    } catch (error) {
      log(ctx, 'warn', [`注册工具 ${tool.name} 失败：${error?.message ?? error}`]);
    }
  }
}

export function apply(ctx, rawConfig = {}) {
  initializeStore(rawConfig);
  const disposers = [];

  const runtimeApi = {
    config: () => getEffectiveConfig(),
    capability: () => null,
    chatStore: null,
    memoryStore: null,
    fetch: (...args) => fetch(...args),
    log: (...args) => log(ctx, 'info', args),
    warn: (...args) => log(ctx, 'warn', args),
    registerTool: (definition) => registerLegacyTool(ctx, disposers, definition),
    get model() { return getLlmConfig().model; },
    get baseUrl() { return getLlmConfig().baseUrl; },
    get apiKey() { return getLlmConfig().apiKey; },
    get vision() { return getLlmConfig().vision; },
  };

  ctx.effect(() => {
    setup(runtimeApi);
    registerStartStopTools(ctx, disposers);
    activate();
    return () => {
      try { deactivate(); } catch (error) { log(ctx, 'warn', [`停用直播插件失败：${error?.message ?? error}`]); }
      for (const dispose of disposers.splice(0)) {
        try { dispose(); } catch { /* ignore */ }
      }
    };
  });

  registerUiApi(ctx, {
    startWatching,
    stopWatching,
    restartWatcher,
    log: (message) => log(ctx, 'warn', [message]),
  });
}
