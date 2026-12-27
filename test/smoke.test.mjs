import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('bundle applies, registers tools, answers status, and disposes cleanly', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-bili-live-test-'));
  process.env.BILI_LIVE_DATA_DIR = temp;
  process.env.BILI_SESSDATA = '';
  process.env.BILI_JCT = '';
  delete process.env.BILI_LIVE_LLM_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.BILI_LIVE_LLM_MODEL;
  delete process.env.BILI_LIVE_LLM_BASE_URL;

  let cleanup = null;
  try {
    const { apply } = await import('../index.js');
    const tools = new Map();

    const ctx = {
      tools: {
        register(definition) {
          assert.ok(!tools.has(definition.name), `duplicate tool ${definition.name}`);
          tools.set(definition.name, definition);
          return () => { tools.delete(definition.name); };
        },
      },
      effect(factory) {
        cleanup = factory();
        assert.equal(typeof cleanup, 'function');
        return cleanup;
      },
      logger: { info() {}, warn() {}, error() {} },
    };

    apply(ctx, { enabled: false, watchEnabled: false });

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

    cleanup();
    assert.equal(tools.size, 0);
    cleanup = null;
  } finally {
    if (cleanup) cleanup();
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
