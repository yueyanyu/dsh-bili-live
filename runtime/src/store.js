/**
 * DSH-side replacement for QQ Agent's core config store.
 *
 * The original bili-live runtime reads its settings from the host application's
 * config API. In DeepSeek Harness the plugin owns this small, private JSON store
 * instead. The host's bundle config seeds it on first run; later room switches
 * and one-shot switches (such as `speakerReset`) persist here without touching
 * the user's cordis.patch.yml.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DSH_HOME = String(process.env.DSH_HOME || '').trim() || path.join(os.homedir(), '.dsh');

/** Root directory the ported runtime uses for all of its private state. */
export const DATA_DIR = String(process.env.BILI_LIVE_DATA_DIR || '').trim()
  || path.join(DSH_HOME, 'bili-live-data');

export const PLUGIN_DATA_DIR = path.join(DATA_DIR, 'bili-live');
const SETTINGS_FILE = path.join(PLUGIN_DATA_DIR, 'settings.json');

let settings = {};
let seedSettings = {};
let seedSignature = '';
let initialized = false;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Deterministic JSON encoding so harmless key reordering does not reset settings. */
function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function readSettingsFile() {
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (!isPlainObject(data)) return null;
    return {
      seedSignature: typeof data.seedSignature === 'string' ? data.seedSignature : '',
      settings: isPlainObject(data.settings) ? data.settings : {},
    };
  } catch {
    return null;
  }
}

function persist() {
  try {
    fs.mkdirSync(PLUGIN_DATA_DIR, { recursive: true });
    const tmp = `${SETTINGS_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({
      version: 1,
      updatedAt: Date.now(),
      seedSignature,
      settings,
    }, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, SETTINGS_FILE);
    try { fs.chmodSync(SETTINGS_FILE, 0o600); } catch { /* Windows and some filesystems ignore mode */ }
  } catch (error) {
    console.warn('[bili-live] 无法保存设置文件：', error?.message ?? error);
  }
}

/**
 * Seed the runtime once per host config revision.
 *
 * - First run with a given bundle config: persist that config as the starting
 *   point.
 * - Restart with the same bundle config: keep the user's persisted selections.
 * - Bundle config edited and reloaded: treat it as a new seed.
 */
export function initializeStore(seedConfig) {
  const seed = isPlainObject(seedConfig) ? { ...seedConfig } : {};
  seedSettings = { ...seed };
  const signature = stableStringify(seed);
  const persisted = readSettingsFile();
  if (persisted && persisted.seedSignature === signature) {
    settings = { ...persisted.settings };
  } else {
    settings = { ...seed };
    seedSignature = signature;
    persist();
  }
  initialized = true;
  return { ...settings };
}

function sanitizeKey(key) {
  return key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
}

export function getStoredConfig() {
  return initialized ? { ...settings } : {};
}

/** The host bundle's configured defaults, unaffected by room switches. */
export function getSeedConfig() {
  return { ...seedSettings };
}

/** Persist a partial settings update; used by room switching and one-shot flags. */
export function setStoredConfig(patch) {
  if (!isPlainObject(patch)) return getStoredConfig();
  const next = { ...settings };
  for (const [key, value] of Object.entries(patch)) {
    if (sanitizeKey(key)) next[key] = value;
  }
  settings = next;
  persist();
  return { ...settings };
}

/** Environment variables win, so cookies and tokens need not be written to disk. */
export function getEffectiveConfig() {
  const current = getStoredConfig();
  const envSess = String(process.env.BILI_SESSDATA || '').trim();
  const envJct = String(process.env.BILI_JCT || '').trim();
  const envPython = String(process.env.BILI_LIVE_PYTHON || '').trim();
  const envFfmpeg = String(process.env.BILI_LIVE_FFMPEG || '').trim();
  let python = envPython;
  if (!python) {
    const configured = String(current.sttPython || '').trim();
    if (!configured || configured === 'python' || configured === 'python3') {
      // Match the venv created by scripts/setup-env.ps1 so a default install
      // works without pointing sttPython at an absolute path.
      const candidate = process.platform === 'win32'
        ? path.join(DATA_DIR, 'venv', 'Scripts', 'python.exe')
        : path.join(DATA_DIR, 'venv', 'bin', 'python');
      if (fs.existsSync(candidate)) python = candidate;
    }
  }
  return {
    ...current,
    ...(envSess ? { bilibiliSessdata: envSess } : {}),
    ...(envJct ? { bilibiliJct: envJct } : {}),
    ...(python ? { sttPython: python } : {}),
    ...(envFfmpeg ? { ffmpegPath: envFfmpeg } : {}),
  };
}
