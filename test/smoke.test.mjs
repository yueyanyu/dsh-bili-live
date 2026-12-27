import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

function invoke(handler, { method = 'GET', url, body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = Readable.from(body ? [Buffer.from(body)] : []);
    req.method = method;
    req.url = url;
    req.headers = headers;
    let status = 200;
    let responseHeaders = {};
    const chunks = [];
    const res = {
      headersSent: false,
      writeHead(code, values) { status = code; responseHeaders = values || {}; this.headersSent = true; },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk));
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status, headers: responseHeaders, text, json });
      },
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

test('bundle applies, registers tools, serves the settings API, and disposes cleanly', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-bili-live-test-'));
  process.env.BILI_LIVE_DATA_DIR = temp;
  process.env.BILI_SESSDATA = '';
  process.env.BILI_JCT = '';
  delete process.env.BILI_LIVE_LLM_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.BILI_LIVE_LLM_MODEL;
  delete process.env.BILI_LIVE_LLM_BASE_URL;

  let cleanup = null;
  const webCleanups = [];
  try {
    const { apply } = await import('../index.js');
    const tools = new Map();
    let routeHandler = null;
    const registeredRoutes = [];

    const ctx = {
      tools: {
        register(definition) {
          assert.ok(!tools.has(definition.name), `duplicate tool ${definition.name}`);
          tools.set(definition.name, definition);
          return () => { tools.delete(definition.name); };
        },
      },
      inject(dependencies, callback) {
        if (!dependencies.includes('webServer')) return;
        callback({
          effect(factory) {
            const dispose = factory();
            if (typeof dispose === 'function') webCleanups.push(dispose);
            return dispose;
          },
          webServer: {
            register(route) {
              assert.equal(route.kind, 'exact');
              registeredRoutes.push(route.path);
              routeHandler = route.handler;
              return () => { routeHandler = null; };
            },
          },
        });
      },
      effect(factory) {
        cleanup = factory();
        assert.equal(typeof cleanup, 'function');
        return cleanup;
      },
      logger: { info() {}, warn() {}, error() {} },
    };

    apply(ctx, { enabled: false, watchEnabled: false });
    assert.equal(typeof routeHandler, 'function');
    assert.deepEqual(registeredRoutes.sort(), [
      '/bili-live/api/action', '/bili-live/api/settings', '/bili-live/api/state', '/bili-live/api/status',
    ]);

    assert.deepEqual([...tools.keys()].sort(), [
      'bili_live_consolidate_memory',
      'bili_live_context',
      'bili_live_emoticons',
      'bili_live_reset_voiceprint',
      'bili_live_rooms',
      'bili_live_start',
      'bili_live_status',
      'bili_live_stop',
      'bili_live_switch_room',
    ]);

    const signal = new AbortController().signal;
    const statusTool = tools.get('bili_live_status');
    const status = await statusTool.execute({}, { signal });
    assert.equal(typeof status, 'string');
    assert.match(status, /直播间/);
    assert.match(status, /已回复 0 次/);
    assert.match(status, /观看状态：未观看｜弹幕 WebSocket：未连接/);
    assert.match(status, /转写 worker：未启动/);
    const rendered = statusTool.output.render({}, status);
    assert.deepEqual(rendered, [{ type: 'text', text: status }]);

    const context = await tools.get('bili_live_context').execute({}, { signal });
    assert.match(context, /当前没有在看直播/);

    await assert.rejects(
      () => tools.get('bili_live_start').execute({}, { signal }),
      /直播插件总开关 enabled=false/,
    );

    const schema = statusTool.parameters;
    assert.equal(schema.type, 'object');
    assert.ok(statusTool.output.schema);
    assert.equal(typeof statusTool.description, 'string');

    const stateResponse = await invoke(routeHandler, { url: '/bili-live/api/state' });
    assert.equal(stateResponse.status, 200);
    assert.equal(stateResponse.json.ok, true);
    assert.equal(stateResponse.json.schema.groups.length, 12);
    assert.ok(stateResponse.json.schema.groups.some((group) => group.id === 'reply'));
    assert.equal(stateResponse.json.values.bilibiliSessdata, '');
    assert.equal(stateResponse.json.values.llmApiKey, '');
    assert.equal(stateResponse.json.secrets.bilibiliSessdata.configured, false);
    assert.equal(stateResponse.json.status.active, false);
    assert.equal(typeof routeHandler, 'function');

    const noMarker = await invoke(routeHandler, {
      method: 'POST', url: '/bili-live/api/settings', body: JSON.stringify({ patch: { frameIntervalSec: 75 } }),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(noMarker.status, 415);

    const saved = await invoke(routeHandler, {
      method: 'POST', url: '/bili-live/api/settings', body: JSON.stringify({ patch: { frameIntervalSec: 75 } }),
      headers: { 'content-type': 'application/json', 'x-bili-live-request': '1' },
    });
    assert.equal(saved.status, 200, saved.text);
    assert.equal(saved.json.ok, true);
    assert.equal(saved.json.state.values.frameIntervalSec, 75);
    assert.equal(stateResponse.json.values.frameIntervalSec === undefined || stateResponse.json.values.frameIntervalSec !== 75, true);

    const rejected = await invoke(routeHandler, {
      method: 'POST', url: '/bili-live/api/settings', body: JSON.stringify({ patch: { frameMode: 'not-a-mode' } }),
      headers: { 'content-type': 'application/json', 'x-bili-live-request': '1' },
    });
    assert.equal(rejected.status, 400);
    assert.equal(rejected.json.ok, false);
    assert.match(rejected.json.error, /截图方式/);

    const unknownAction = await invoke(routeHandler, {
      method: 'POST', url: '/bili-live/api/action', body: JSON.stringify({ action: 'nope' }),
      headers: { 'content-type': 'application/json', 'x-bili-live-request': '1' },
    });
    assert.equal(unknownAction.status, 400);

    const statusResponse = await invoke(routeHandler, { url: '/bili-live/api/status' });
    assert.equal(statusResponse.status, 200);
    assert.equal(statusResponse.json.ok, true);
    assert.equal(statusResponse.json.status.active, false);

    cleanup();
    for (const dispose of webCleanups.splice(0)) dispose();
    assert.equal(tools.size, 0);
    assert.equal(routeHandler, null);
    cleanup = null;
  } finally {
    if (cleanup) cleanup();
    for (const dispose of webCleanups.splice(0)) { try { dispose(); } catch { /* ignore */ } }
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
