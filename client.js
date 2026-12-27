/**
 * dsh-bili-live — browser half.
 *
 * A settings page in the same visual language as DSH, available both as a
 * sidebar panel (like QQ Agent's live tab) and as a Plugins/Settings section.
 * React is supplied by the DSH client's module table; no external assets.
 */
window.__ModuleLoader__.load({
  id: 'dsh-bili-live',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useMemo, useRef, useState } = React;

    const NS = 'bili.live.settings';
    const PANEL_ID = 'bili-live';

    const zh = {
      nav: 'B站直播',
      title: 'B站直播',
      subtitle: '查看 B 站直播状态，并可视化调整直播、转写、互动与记忆设置。',
      refresh: '刷新状态',
      reload: '重载运行',
      reloading: '重载中…',
      start: '开始观看',
      starting: '启动中…',
      stop: '停止观看',
      stopping: '停止中…',
      loading: '正在读取直播设置…',
      loadFailed: '读取直播设置失败',
      retry: '重试',
      'status.title': '当前直播状态',
      'status.live': '观看中',
      'status.idle': '未观看',
      'status.updatedAt': '更新于 {time}',
      'metric.room': '直播间',
      'metric.streamer': '主播',
      'metric.liveState': '开播状态',
      'metric.auth': 'B站账号',
      'metric.danmaku': '弹幕缓冲',
      'metric.transcripts': '语音转写',
      'metric.worker': '转写 worker',
      'metric.audio': '音频',
      'metric.frame': '最近截图',
      'metric.singing': '音频判定',
      'metric.replies': '已回复',
      'metric.memory': '直播间记忆',
      'value.notConnected': '未连接',
      'value.liveOn': '直播中',
      'value.liveOff': '未开播',
      'value.wsConnected': 'WebSocket 已连接',
      'value.wsDisconnected': 'WebSocket 未连接',
      'value.wsPending': 'WebSocket 重连中',
      'value.never': '还没有',
      'value.workerReady': '已就绪',
      'value.workerStarting': '启动中…',
      'value.workerStopped': '未启动',
      'value.singing': '唱歌中',
      'value.notSinging': '非唱歌',
      'value.singingWaiting': '等待音频分类',
      'value.authUnset': '未配置登录态',
      'value.authUnknown': '尚未校验',
      'value.notAvailable': '—',
      'value.visits': '第 {n} 次来',
      'monitor.title': '唱歌判定监控',
      'monitor.speech': '人声',
      'monitor.singing': '唱歌',
      'monitor.music': '音乐',
      'monitor.noData': '等待 YAMNet 音频分类结果…',
      'room.title': '切换直播间',
      'room.desc': '输入 B 站直播间号后切换并开始观看；也可以从进过的房间中选择。',
      'room.placeholder': '直播间号，例如 5440',
      'room.switch': '切换并开始',
      'room.switching': '切换中…',
      'room.history': '进过的直播间',
      'room.note': '弹幕 WebSocket、点赞、原生表情与发送弹幕需要 B 站登录态；截图、音频读取和本地转写不需要。',
      'group.room.title': '直播间与连接',
      'group.room.desc': '选择直播方式、自动找房、定时进入、断流重连和自动点赞。DSH 版不包含 QQ 通道与明日方舟/MAA 集成。',
      'group.audio.title': '语音转文字（ASR）',
      'group.audio.desc': '音频流、VAD 切句、转写引擎/模型、声纹区分和音频预处理。保存后会重启转写 worker。',
      'group.singing.title': '唱歌判定',
      'group.singing.desc': '用 YAMNet 分数、持续时间、退出迟滞和歌词抑制判断当前是不是在唱歌。',
      'group.cheer.title': '打 call',
      'group.cheer.desc': '唱歌时发什么、用哪个 B 站原生表情以及冷却时间。DSH 版不显示 QQ 表情库设置。',
      'group.emoticon.title': '直播间表情库',
      'group.emoticon.desc': '控制可用表情包、日常语义表情、关键词联动表情和免计次数。优先级：语义表情命中 → 关键词联动 → 纯文字。',
      'group.emoticon-semantics.title': '表情语义解释',
      'group.emoticon-semantics.desc': '给表情名补充别名、梗、情绪或触发词，让模型按语义选择原生表情。',
      'group.reply.title': '弹幕回复与触发',
      'group.reply.desc': '是否自动回复、频率限制、关键词/@ 触发、上下文权重和屏蔽规则。DSH 版只发送到 B 站弹幕，不提供 QQ 回复目标。',
      'group.picture.title': '画面与截图',
      'group.picture.desc': '直播画面截图方式、间隔和最大宽度；智能判断模式只让自动回复的视觉模型按需截图。',
      'group.memory.title': '记忆与身份',
      'group.memory.desc': '直播间/常客记忆、印象整合和主人 B 站身份映射。DSH 版不写入 QQ 会话存档。',
      'group.persona.title': '直播人格',
      'group.persona.desc': '自动回复使用的直播人格、Bot 名称和额外规则；原 QQ 全局人设不会自动带入。',
      'group.credentials.title': '凭证与运行环境',
      'group.credentials.desc': 'B 站登录态、登录状态检查间隔和 ffmpeg。凭证留空表示不修改已保存值。',
      'group.llm.title': '自动回复模型',
      'group.llm.desc': '仅用于插件自己的自动回复与记忆整理，不会写入当前 DSH 会话，也不会显示成对话消息。',
      'action.resetVoiceprint': '重置主播声纹',
      'action.resetVoiceprintDesc': '清空当前直播间已登记的主播声纹；下一段语音会重新识别。',
      'action.resetVoiceprintButton': '重置声纹',
      'action.resetVoiceprintBusy': '重置中…',
      'action.consolidate': '立即整理直播记忆',
      'action.consolidateDesc': '把积累的主播/常客记录交给模型整合成印象；需要已配置自动回复模型。',
      'action.consolidateButton': '立即整理',
      'action.consolidateBusy': '整理中…',
      'secret.configured': '已保存',
      'secret.unset': '未设置',
      'secret.leaveBlank': '留空表示不修改',
      'secret.clear': '清除',
      'secret.envHint': '当前由环境变量提供；界面保存不会覆盖环境变量。',
      'secret.clearConfirm': '确定要清除已保存的「{label}」吗？',
      'field.modified': '已修改',
      'field.emptyNumber': '请输入数字',
      'save.unsaved': '{n} 项修改未保存',
      'save.clean': '没有未保存的修改',
      'save.discard': '撤销修改',
      'save.apply': '保存并应用',
      'save.saving': '保存并重启中…',
      'save.hint': '保存会重启直播运行时，正在观看的房间会短暂重连。',
      'notice.nothing': '没有需要保存的更改。',
      'notice.saved': '设置已保存并应用。',
      'notice.reloading': '已重新加载直播运行时。',
      'notice.errorPrefix': '操作失败：',
      'notice.cleared': '已清除保存的「{label}」。',
      'notice.unsavedBlock': '请先保存或撤销当前修改。',
      'error.last': '最近错误',
      'error.stt': '转写错误',
      'audio.bytes': '{mb} MB',
      'audio.noData': '尚未收到音频',
    };

    const en = {
      nav: 'Bilibili live',
      title: 'Bilibili live',
      subtitle: 'Watch a Bilibili room with live status and visual controls for capture, transcription, interaction and memory.',
      refresh: 'Refresh status',
      reload: 'Reload runtime',
      reloading: 'Reloading…',
      start: 'Start watching',
      starting: 'Starting…',
      stop: 'Stop watching',
      stopping: 'Stopping…',
      loading: 'Loading live settings…',
      loadFailed: 'Could not load live settings',
      retry: 'Retry',
      'status.title': 'Live status',
      'status.live': 'Watching',
      'status.idle': 'Not watching',
      'status.updatedAt': 'Updated {time}',
      'metric.room': 'Room',
      'metric.streamer': 'Streamer',
      'metric.liveState': 'Stream state',
      'metric.auth': 'Bilibili account',
      'metric.danmaku': 'Danmaku buffer',
      'metric.transcripts': 'Transcripts',
      'metric.worker': 'Transcription worker',
      'metric.audio': 'Audio',
      'metric.frame': 'Last screenshot',
      'metric.singing': 'Audio classification',
      'metric.replies': 'Replies',
      'metric.memory': 'Room memory',
      'value.notConnected': 'Not connected',
      'value.liveOn': 'Live',
      'value.liveOff': 'Offline',
      'value.wsConnected': 'WebSocket connected',
      'value.wsDisconnected': 'WebSocket disconnected',
      'value.wsPending': 'WebSocket reconnecting',
      'value.never': 'Not yet',
      'value.workerReady': 'Ready',
      'value.workerStarting': 'Starting…',
      'value.workerStopped': 'Stopped',
      'value.singing': 'Singing',
      'value.notSinging': 'Not singing',
      'value.singingWaiting': 'Waiting for audio classifier',
      'value.authUnset': 'Not configured',
      'value.authUnknown': 'Not checked yet',
      'value.notAvailable': '—',
      'value.visits': 'Visit {n}',
      'monitor.title': 'Singing classifier monitor',
      'monitor.speech': 'Speech',
      'monitor.singing': 'Singing',
      'monitor.music': 'Music',
      'monitor.noData': 'Waiting for YAMNet classification…',
      'room.title': 'Switch room',
      'room.desc': 'Enter a Bilibili room number to switch and start watching, or choose a room you visited before.',
      'room.placeholder': 'Room number, for example 5440',
      'room.switch': 'Switch and start',
      'room.switching': 'Switching…',
      'room.history': 'Visited rooms',
      'room.note': 'Danmaku WebSocket, likes, native emoticons and posting need a Bilibili login. Screenshots, audio capture and local transcription do not.',
      'group.room.title': 'Room and connection',
      'group.room.desc': 'Choose how to find a room, scheduled entry, reconnect delay and automatic likes. The DSH edition has no QQ channel or Arknights/MAA integration.',
      'group.audio.title': 'Speech to text (ASR)',
      'group.audio.desc': 'Audio stream, VAD sentence splitting, transcription engine/model, speaker separation and preprocessing. Saving restarts the transcription worker.',
      'group.singing.title': 'Singing detection',
      'group.singing.desc': 'YAMNet scores, duration, exit grace and lyric suppression decide whether the stream is singing.',
      'group.cheer.title': 'Cheering',
      'group.cheer.desc': 'What to post while singing, which native Bilibili emoticon to use and its cooldown. QQ sticker settings are not part of the DSH edition.',
      'group.emoticon.title': 'Room emoticons',
      'group.emoticon.desc': 'Semantic and keyword-triggered native emoticon replies, allowed emoticon families and rate-limit behavior.',
      'group.emoticon-semantics.title': 'Emoticon meanings',
      'group.emoticon-semantics.desc': 'Describe emoticon aliases, memes or trigger words so the model can choose a native emoticon by meaning.',
      'group.reply.title': 'Danmaku replies and triggers',
      'group.reply.desc': 'Automatic replies, rate limits, keyword/@ triggers, context weights and blocking. The DSH edition posts only to Bilibili danmaku.',
      'group.picture.title': 'Frames and screenshots',
      'group.picture.desc': 'Screenshot mode, interval and width. Smart mode lets only the optional visual reply model request frames.',
      'group.memory.title': 'Memory and identity',
      'group.memory.desc': 'Streamer and regular-viewer memories, impression consolidation and Bilibili identity mapping. QQ chat archives are not available.',
      'group.persona.title': 'Live persona',
      'group.persona.desc': 'Persona text and bot name used by optional automatic replies. QQ Agent’s global persona is not imported automatically.',
      'group.credentials.title': 'Credentials and runtime',
      'group.credentials.desc': 'Bilibili login, auth check interval and ffmpeg. Leaving a credential blank keeps the saved value.',
      'group.llm.title': 'Reply model',
      'group.llm.desc': 'Used only by the plugin’s optional replies and memory consolidation; these calls are not shown as messages in the current DSH session.',
      'action.resetVoiceprint': 'Reset streamer voiceprint',
      'action.resetVoiceprintDesc': 'Clear the current room’s streamer voiceprint; the next speech segment will enroll a new one.',
      'action.resetVoiceprintButton': 'Reset voiceprint',
      'action.resetVoiceprintBusy': 'Resetting…',
      'action.consolidate': 'Consolidate live memory now',
      'action.consolidateDesc': 'Send accumulated streamer/viewer notes to the configured reply model and turn them into impressions.',
      'action.consolidateButton': 'Consolidate now',
      'action.consolidateBusy': 'Consolidating…',
      'secret.configured': 'Saved',
      'secret.unset': 'Not set',
      'secret.leaveBlank': 'Leave blank to keep saved value',
      'secret.clear': 'Clear',
      'secret.envHint': 'Currently supplied by an environment variable; saving this page does not override it.',
      'secret.clearConfirm': 'Clear the saved “{label}”?',
      'field.modified': 'Modified',
      'field.emptyNumber': 'Enter a number',
      'save.unsaved': '{n} unsaved change(s)',
      'save.clean': 'No unsaved changes',
      'save.discard': 'Discard changes',
      'save.apply': 'Save and apply',
      'save.saving': 'Saving and restarting…',
      'save.hint': 'Saving restarts the live runtime; a room being watched will reconnect shortly.',
      'notice.nothing': 'Nothing to save.',
      'notice.saved': 'Settings saved and applied.',
      'notice.reloading': 'Live runtime reloaded.',
      'notice.errorPrefix': 'Action failed: ',
      'notice.cleared': 'Cleared saved “{label}”.',
      'notice.unsavedBlock': 'Save or discard the current changes first.',
      'error.last': 'Last error',
      'error.stt': 'Transcription error',
      'audio.bytes': '{mb} MB',
      'audio.noData': 'No audio received yet',
    };

    function tf(t, key, vars) {
      let value = String(t(key));
      for (const name of Object.keys(vars || {})) value = value.replaceAll(`{${name}}`, String(vars[name]));
      return value;
    }

    function apiUrl(path) {
      const relative = ('bili-live/api/' + path).replace(/^\/+/, '');
      if (typeof document === 'undefined') return '/' + relative;
      const url = new URL(relative, document.baseURI);
      return `${url.pathname}${url.search}`;
    }

    async function apiRequest(path, init) {
      const options = Object.assign({ cache: 'no-store', credentials: 'same-origin' }, init || {});
      const headers = Object.assign({
        'x-bili-live-request': '1',
        'accept': 'application/json',
      }, options.headers || {});
      options.headers = headers;
      let response;
      try {
        response = await fetch(apiUrl(path), options);
      } catch (error) {
        throw new Error(`无法连接 DSH 的直播设置接口：${error?.message ?? error}`);
      }
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* handled below */ }
      if (!response.ok) {
        throw new Error((data && data.error) || `HTTP ${response.status}`);
      }
      if (!data) throw new Error('接口返回了空响应');
      return data;
    }

    function postJson(path, body) {
      return apiRequest(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
    }

    function isBool(field) { return field.type === 'boolean'; }

    function initialDraftValue(field, values) {
      const value = values[field.key];
      if (isBool(field)) return value === true;
      if (value === undefined || value === null) return '';
      return String(value);
    }

    function toDraft(state) {
      const draft = {};
      for (const group of state.schema.groups) {
        for (const field of group.fields) {
          if (field.action) continue;
          draft[field.key] = initialDraftValue(field, state.values);
        }
      }
      return draft;
    }

    function entryDirty(field, draft, values) {
      if (field.secret) return String(draft[field.key] || '').trim() !== '';
      return draft[field.key] !== initialDraftValue(field, values);
    }

    function dirtyKeysOf(state, draft) {
      if (!state || !draft) return [];
      const keys = [];
      for (const group of state.schema.groups) {
        for (const field of group.fields) {
          if (field.action) continue;
          if (entryDirty(field, draft, state.values)) keys.push(field.key);
        }
      }
      return keys;
    }

    function fieldList(state) {
      const fields = [];
      for (const group of state.schema.groups) for (const field of group.fields) if (!field.action) fields.push(field);
      return fields;
    }

    function buildPatch(state, draft) {
      const patch = {};
      const errors = [];
      for (const field of fieldList(state)) {
        if (!entryDirty(field, draft, state.values)) continue;
        const key = field.key;
        if (field.secret) {
          patch[key] = String(draft[key] || '').trim();
          continue;
        }
        if (isBool(field)) { patch[key] = Boolean(draft[key]); continue; }
        if (field.type === 'number') {
          const raw = String(draft[key] ?? '').trim();
          if (raw === '') { errors.push(`${field.label}：${field.emptyNumber || '请输入数字'}`); continue; }
          const number = Number(raw);
          if (!Number.isFinite(number)) { errors.push(`${field.label}：请输入有效数字`); continue; }
          if (field.min !== undefined && number < field.min) { errors.push(`${field.label}：不能小于 ${field.min}`); continue; }
          if (field.max !== undefined && number > field.max) { errors.push(`${field.label}：不能大于 ${field.max}`); continue; }
          patch[key] = number;
          continue;
        }
        patch[key] = String(draft[key] ?? '');
      }
      return { patch, errors };
    }

    function formatClock(ts, neverText) {
      if (!ts) return neverText;
      try {
        return new Date(ts).toLocaleString(undefined, { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      } catch { return neverText; }
    }

    function formatMegabytes(bytes) {
      const n = Number(bytes) || 0;
      if (n <= 0) return '0 MB';
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      return `${(n / 1024 / 1024).toFixed(1)} MB`;
    }

    function LiveGlyph({ size }) {
      const s = size || 18;
      return h('svg', {
        width: s, height: s, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('path', { d: 'M8.2 3.4 11 6.5M15.8 3.4 13 6.5' }),
        h('rect', { x: 2.6, y: 6.6, width: 18.8, height: 14.2, rx: 4 }),
        h('path', { d: 'M10.2 10.4 15 13.7 10.2 17Z', fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 18.8, cy: 9.3, r: 1.5, fill: 'currentColor', stroke: 'none' })
      );
    }

    function SidebarIcon(props) { return h(LiveGlyph, { size: props?.size ?? 16 }); }

    function Spinner() {
      return h('span', { className: 'bl-spinner', 'aria-hidden': 'true' });
    }

    function Pill({ tone, children }) {
      return h('span', { className: `bl-pill bl-pill--${tone || 'neutral'}` }, children);
    }

    function Button({ variant, busy, disabled, onClick, children, title, type }) {
      const variantClass = variant ? ` bl-btn--${variant}` : '';
      return h('button', {
        type: type || 'button',
        className: `bl-btn${variantClass}${busy ? ' is-busy' : ''}`,
        disabled: Boolean(disabled || busy),
        title: title || undefined,
        onClick: onClick || undefined,
      }, busy ? h(Spinner) : null, h('span', null, children));
    }

    function Toggle({ id, checked, disabled, onChange, label }) {
      return h('button', {
        type: 'button', id,
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        disabled: Boolean(disabled),
        className: `bl-switch${checked ? ' is-on' : ''}`,
        onClick: () => onChange(!checked),
      }, h('span', { className: 'bl-switch-knob', 'aria-hidden': 'true' }));
    }

    function SelectControl({ id, value, disabled, onChange, options, ariaLabel }) {
      return h('div', { className: 'bl-select-wrap' },
        h('select', {
          id, 'aria-label': ariaLabel || undefined, className: 'bl-input bl-select', value: value ?? '',
          disabled: Boolean(disabled), onChange: (event) => onChange(event.target.value),
        }, options.map((option) => h('option', { key: option.value, value: option.value }, option.label)))
      );
    }

    function chooseOptions(field, data) {
      const dynamic = data.options && data.options[field.key];
      if (Array.isArray(dynamic) && dynamic.length) return dynamic;
      if (Array.isArray(field.values)) return field.values.map((value) => ({ value, label: value }));
      return [];
    }

    function FieldControl({ field, value, dirty, disabled, data, t, onChange, onClearSecret }) {
      const id = `bl-field-${field.key}`;
      const descId = field.description ? `${id}-hint` : undefined;
      const common = {
        id, 'aria-describedby': descId, disabled: Boolean(disabled), className: 'bl-input',
      };
      let control;
      if (field.type === 'boolean') {
        control = h(Toggle, { id, checked: Boolean(value), disabled, label: field.label, onChange: (next) => onChange(next) });
      } else if (field.type === 'enum' || field.key === 'sttModel' || field.key === 'semanticEmbedding') {
        let options = chooseOptions(field, data);
        if (!options.some((option) => option.value === String(value ?? ''))) {
          options = [{ value: String(value ?? ''), label: String(value ?? '') }, ...options];
        }
        control = h(SelectControl, { id, value, disabled, onChange, options, ariaLabel: field.label });
      } else if (field.type === 'number') {
        control = h('input', {
          ...common, type: 'number', value: value ?? '', inputMode: 'decimal',
          step: field.step !== undefined ? field.step : 'any',
          min: field.min !== undefined ? field.min : undefined,
          max: field.max !== undefined ? field.max : undefined,
          onChange: (event) => onChange(event.target.value),
        });
      } else if (field.multiline) {
        control = h('textarea', {
          ...common, className: 'bl-input bl-textarea', rows: 3, value: value ?? '',
          onChange: (event) => onChange(event.target.value),
          placeholder: field.secret ? t('secret.leaveBlank') : undefined,
          spellCheck: 'false',
        });
      } else if (field.secret) {
        control = h('input', {
          ...common, type: 'password', autoComplete: 'new-password', value: value ?? '',
          onChange: (event) => onChange(event.target.value),
          placeholder: field.secret ? t('secret.leaveBlank') : undefined,
        });
      } else {
        control = h('input', {
          ...common, type: 'text', autoComplete: 'off', value: value ?? '',
          onChange: (event) => onChange(event.target.value),
        });
      }
      const secretInfo = field.secret ? (data.secrets && data.secrets[field.key]) || {} : null;
      const metadata = [];
      if (field.secret) {
        metadata.push(h(Pill, { key: 'sec', tone: secretInfo.configured ? 'success' : 'neutral' }, secretInfo.configured ? t('secret.configured') : t('secret.unset')));
        if (secretInfo.env) metadata.push(h('span', { key: 'env', className: 'bl-env-note' }, t('secret.envHint')));
        if (secretInfo.configured && !secretInfo.env && onClearSecret) {
          metadata.push(h('button', { key: 'clear', type: 'button', className: 'bl-link-btn', disabled: Boolean(disabled), onClick: () => onClearSecret(field) }, t('secret.clear')));
        }
      }
      if (dirty) metadata.push(h('span', { key: 'dirty', className: 'bl-dirty-badge' }, t('field.modified')));
      return h('div', {
        key: field.key,
        className: `bl-field${field.multiline ? ' bl-field--wide' : ''}${field.type === 'boolean' ? ' bl-field--switch' : ''}${dirty ? ' is-dirty' : ''}`,
        'data-field': field.key,
      },
        h('div', { className: 'bl-field-head' },
          h('label', { htmlFor: id, className: 'bl-field-label' }, field.label),
          field.type === 'boolean' ? control : null,
          h('div', { className: 'bl-field-meta' }, metadata)
        ),
        field.type === 'boolean' ? null : control,
        field.description ? h('p', { id: descId, className: 'bl-hint' }, field.description) : null
      );
    }

    function ActionField({ field, t, busy, status, disabled, onAction }) {
      const reset = field.action === 'resetVoiceprint';
      const actionKey = reset ? 'resetVoiceprint' : 'consolidateMemory';
      const label = t(reset ? 'action.resetVoiceprint' : 'action.consolidate');
      const desc = t(reset ? 'action.resetVoiceprintDesc' : 'action.consolidateDesc');
      const buttonLabel = busy === actionKey
        ? t(reset ? 'action.resetVoiceprintBusy' : 'action.consolidateBusy')
        : t(reset ? 'action.resetVoiceprintButton' : 'action.consolidateButton');
      const unavailable = reset && !status?.room;
      return h('div', { className: 'bl-field bl-field--wide bl-action-field', key: field.action },
        h('div', { className: 'bl-action-copy' },
          h('div', { className: 'bl-field-label' }, label),
          h('p', { className: 'bl-hint' }, desc)
        ),
        h(Button, {
          variant: reset ? 'secondary' : 'secondary', disabled: disabled || unavailable,
          busy: busy === actionKey, onClick: () => onAction(actionKey),
        }, unavailable ? t('value.notAvailable') : buttonLabel)
      );
    }

    function StatusCard({ data, t, busy, onAction, roomInput, setRoomInput, onRoomSubmit }) {
      const status = data.status || {};
      const room = status.room;
      const auth = status.auth || {};
      const authLabel = !auth.configured ? t('value.authUnset')
        : auth.ok === true ? (auth.uname || auth.uid || t('value.authUnknown'))
        : (auth.message || t('value.authUnknown'));
      const workerLabel = status.sttWorker ? t('value.workerReady') : (status.sttWorkerStarting ? t('value.workerStarting') : t('value.workerStopped'));
      const wsLabel = status.wsConnected ? t('value.wsConnected') : (status.wsReconnectPending ? t('value.wsPending') : t('value.wsDisconnected'));
      const singingLabel = status.audioClass ? (status.singing ? t('value.singing') : t('value.notSinging')) : t('value.singingWaiting');
      const audioLabel = status.audioLastAt ? formatMegabytes(status.audioBytes) : t('audio.noData');
      const frameLabel = status.latestFrameAt ? formatClock(status.latestFrameAt, t('value.never')) : t('value.never');
      const replyLabel = status.lastReplyAt ? `${status.replyCount || 0} · ${formatClock(status.lastReplyAt, '')}` : String(status.replyCount || 0);
      const memory = status.memory;
      const memoryText = memory ? `${tf(t, 'value.visits', { n: memory.visits || 1 })}${memory.summary ? ` · ${memory.summary}` : (memory.impression ? ` · ${memory.impression}` : '')}` : t('value.notAvailable');
      const metrics = [
        { label: t('metric.room'), value: room ? (room.title || room.roomId) : t('value.notConnected'), sub: room && room.title && room.roomId ? `#${room.roomId}` : '', title: room?.title || '' },
        { label: t('metric.streamer'), value: room?.uname || t('value.notAvailable'), sub: room?.uid ? `UID ${room.uid}` : '' },
        { label: t('metric.liveState'), value: room ? (room.liveStatus === 1 ? t('value.liveOn') : t('value.liveOff')) : t('value.notAvailable') },
        { label: t('metric.auth'), value: authLabel, tone: auth.ok === true ? 'success' : (auth.configured ? 'warning' : 'neutral'), title: auth.message || '' },
        { label: t('metric.danmaku'), value: `${status.danmaku || 0}`, sub: wsLabel, tone: status.wsConnected ? 'success' : 'neutral' },
        { label: t('metric.transcripts'), value: `${status.transcripts || 0}` },
        { label: t('metric.worker'), value: workerLabel, tone: status.sttWorker ? 'success' : (status.sttWorkerStarting ? 'warning' : 'neutral') },
        { label: t('metric.audio'), value: audioLabel, sub: status.audioLastAt ? formatClock(status.audioLastAt, '') : '' },
        { label: t('metric.frame'), value: frameLabel, sub: status.frameMode ? String(status.frameMode) : '' },
        { label: t('metric.singing'), value: singingLabel, title: status.singingReason || '' },
        { label: t('metric.replies'), value: replyLabel },
      ];
      const errors = [];
      if (status.lastError) errors.push({ key: 'last', label: t('error.last'), value: String(status.lastError) });
      if (status.sttLastError) errors.push({ key: 'stt', label: t('error.stt'), value: String(status.sttLastError) });
      const audioClass = status.audioClass;
      const meters = audioClass ? [
        { key: 'speech', label: t('monitor.speech') },
        { key: 'singing', label: t('monitor.singing') },
        { key: 'music', label: t('monitor.music') },
      ] : [];
      return h('section', { className: 'bl-card bl-status-card', 'aria-labelledby': 'bl-status-title' },
        h('div', { className: 'bl-section-head' },
          h('div', { className: 'bl-section-title-wrap' },
            h('div', { className: 'bl-section-eyebrow' },
              h('span', { className: `bl-status-dot${status.active ? ' is-live' : ''}`, 'aria-hidden': 'true' }),
              h(Pill, { tone: status.active ? 'success' : 'neutral' }, status.active ? t('status.live') : t('status.idle')),
              room?.liveStatus === 1 ? h(Pill, { tone: 'live' }, t('value.liveOn')) : null
            ),
            h('h3', { id: 'bl-status-title', className: 'bl-section-title' }, t('status.title')),
            h('p', { className: 'bl-hint bl-status-updated' }, tf(t, 'status.updatedAt', { time: formatClock(data.updatedAt, '') }))
          ),
          h('div', { className: 'bl-actions' },
            h(Button, { variant: 'secondary', busy: busy === 'reload', disabled: Boolean(busy), onClick: () => onAction('reload') }, busy === 'reload' ? t('reloading') : t('reload'))
          )
        ),
        h('div', { className: 'bl-status-grid' },
          metrics.map((metric) => h('div', { className: 'bl-metric', key: metric.label, title: metric.title || undefined },
            h('span', { className: 'bl-metric-label' }, metric.label),
            h('strong', { className: `bl-metric-value${metric.tone ? ` bl-tone-${metric.tone}` : ''}` }, metric.value),
            metric.sub ? h('span', { className: 'bl-metric-sub', title: metric.sub }, metric.sub) : null
          ))
        ),
        memory ? h('div', { className: 'bl-memory-line', title: memoryText },
          h('span', { className: 'bl-memory-label' }, t('metric.memory')), h('span', { className: 'bl-memory-text' }, memoryText)
        ) : null,
        errors.map((error) => h('div', { className: 'bl-alert bl-alert--error', key: error.key },
          h('strong', null, error.label), h('span', null, error.value)
        )),
        h('div', { className: 'bl-monitor' },
          h('div', { className: 'bl-monitor-head' },
            h('span', { className: 'bl-monitor-title' }, t('monitor.title')),
            audioClass ? h('span', { className: 'bl-monitor-time' }, formatClock(status.audioClassAt, '')) : null
          ),
          audioClass ? h('div', { className: 'bl-meters' }, meters.map((meter) => {
            const raw = Number(audioClass[meter.key]) || 0;
            const percent = Math.max(0, Math.min(100, Math.round(raw * 100)));
            return h('div', { className: 'bl-meter', key: meter.key },
              h('span', { className: 'bl-meter-label' }, meter.label),
              h('div', { className: 'bl-meter-track', role: 'meter', 'aria-label': meter.label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent },
                h('div', { className: `bl-meter-fill bl-meter-fill--${meter.key}`, style: { width: `${percent}%` } })
              ),
              h('span', { className: 'bl-meter-number' }, `${percent}%`)
            );
          })) : h('div', { className: 'bl-hint' }, t('monitor.noData')),
          status.singingReason ? h('div', { className: 'bl-hint' }, status.singingReason) : null
        )
      );
    }

    function RoomSwitchCard({ t, busy, blocked, roomInput, setRoomInput, data, onRoomSubmit }) {
      const rooms = Array.isArray(data.rooms) ? data.rooms : [];
      const currentId = data.status?.room?.roomId || '';
      return h('section', { className: 'bl-card' },
        h('div', { className: 'bl-section-head bl-section-head--compact' },
          h('div', null,
            h('h3', { className: 'bl-section-title' }, h('span', { className: 'bl-inline-icon', 'aria-hidden': 'true' }, '📺'), t('room.title')),
            h('p', { className: 'bl-hint' }, t('room.desc'))
          )
        ),
        h('div', { className: 'bl-room-row' },
          h('input', {
            className: 'bl-input', type: 'text', inputMode: 'numeric', list: 'bl-room-history',
            value: roomInput, placeholder: t('room.placeholder'), 'aria-label': t('room.placeholder'),
            disabled: Boolean(busy), onChange: (event) => setRoomInput(event.target.value.replace(/[^\d]/g, '').slice(0, 20)),
            onKeyDown: (event) => { if (event.key === 'Enter' && roomInput.trim() && !busy && !blocked) onRoomSubmit(); },
          }),
          h('datalist', { id: 'bl-room-history' }, rooms.map((room) => h('option', { key: room.roomId, value: room.roomId }, room.title ? `${room.roomId} · ${room.title}` : room.roomId))),
          h(Button, {
            variant: 'secondary', busy: busy === 'switch',
            disabled: Boolean(busy) || Boolean(blocked) || !roomInput.trim(),
            title: blocked && !busy ? t('notice.unsavedBlock') : undefined,
            onClick: onRoomSubmit,
          }, busy === 'switch' ? t('room.switching') : t('room.switch'))
        ),
        rooms.length ? h('div', { className: 'bl-room-history' },
          h('span', { className: 'bl-room-history-label' }, t('room.history')),
          rooms.slice(0, 6).map((room) => h('button', {
            key: room.roomId, type: 'button', className: `bl-history-chip${String(room.roomId) === String(currentId) ? ' is-current' : ''}`,
            disabled: Boolean(busy), title: room.title || room.roomId,
            onClick: () => setRoomInput(String(room.roomId)),
          }, h('span', { className: 'bl-history-id' }, String(room.roomId)), h('span', { className: 'bl-history-name' }, room.title || room.uname || '')))
        ) : null,
        h('p', { className: 'bl-hint bl-room-note' }, t('room.note'))
      );
    }

    function GroupFields({ group, data, draft, t, disabled, busy, onFieldChange, onAction, onClearSecret }) {
      const groupDirty = group.fields.some((field) => !field.action && entryDirty(field, draft, data.values));
      return h('div', { className: 'bl-card bl-group-card' },
        h('div', { className: 'bl-group-head' },
          h('div', { className: 'bl-group-title-wrap' },
            h('span', { className: 'bl-group-icon', 'aria-hidden': 'true' }, group.icon),
            h('div', null,
              h('h3', { className: 'bl-group-title' }, t(`group.${group.id}.title`)),
              h('p', { className: 'bl-hint' }, t(`group.${group.id}.desc`))
            )
          ),
          groupDirty ? h(Pill, { tone: 'warning' }, t('field.modified')) : null
        ),
        h('div', { className: 'bl-fields' }, group.fields.map((field) => field.action
          ? h(ActionField, { key: field.action, field, t, busy, status: data.status, disabled, onAction })
          : h(FieldControl, {
            key: field.key, field, data, t, disabled,
            value: draft[field.key], dirty: entryDirty(field, draft, data.values),
            onChange: (value) => onFieldChange(field.key, value), onClearSecret,
          })
        ))
      );
    }

    function Notice({ notice, onClose }) {
      if (!notice) return null;
      return h('div', { className: `bl-alert${notice.kind === 'error' ? ' bl-alert--error' : ' bl-alert--success'} bl-notice`, role: notice.kind === 'error' ? 'alert' : 'status' },
        h('span', { className: 'bl-notice-text' }, notice.text),
        h('button', { type: 'button', className: 'bl-notice-close', 'aria-label': 'close', onClick: onClose }, '×')
      );
    }

    function BiliLivePage(props) {
      const t = props.t;
      const embedded = props.surface === 'settings';
      const [data, setData] = useState(null);
      const [draft, setDraft] = useState(null);
      const [tab, setTab] = useState('room');
      const [busy, setBusy] = useState('');
      const [notice, setNotice] = useState(null);
      const [loadError, setLoadError] = useState('');
      const [roomInput, setRoomInput] = useState('');
      const aliveRef = useRef(true);
      const dataRef = useRef(null);
      const draftRef = useRef(null);
      dataRef.current = data;
      draftRef.current = draft;

      const fullReload = useMemo(() => async () => {
        try {
          const fresh = await apiRequest('state');
          if (!aliveRef.current) return;
          setData(fresh);
          setDraft(toDraft(fresh));
          setLoadError('');
        } catch (error) {
          if (aliveRef.current) setLoadError(String(error?.message ?? error));
        }
      }, []);

      useEffect(() => {
        aliveRef.current = true;
        fullReload();
        let stopped = false;
        const timer = setInterval(async () => {
          try {
            const fresh = await apiRequest('status');
            if (stopped || !aliveRef.current) return;
            setData((previous) => previous ? { ...previous, status: fresh.status, rooms: fresh.rooms || previous.rooms, updatedAt: fresh.updatedAt || previous.updatedAt } : previous);
          } catch { /* background status refresh is best-effort */ }
        }, 2500);
        return () => { stopped = true; aliveRef.current = false; clearInterval(timer); };
      }, [fullReload]);

      const finalizeResponse = (response) => {
        if (!response || !response.state) return;
        const currentData = dataRef.current;
        const currentDraft = draftRef.current;
        const keep = dirtyKeysOf(currentData, currentDraft);
        setData(response.state);
        setDraft((previousDraft) => {
          const next = toDraft(response.state);
          for (const key of keep) next[key] = previousDraft[key];
          return next;
        });
      };

      const refreshNow = async () => {
        try {
          const fresh = await apiRequest('status');
          if (!aliveRef.current) return;
          setData((previous) => previous ? { ...previous, status: fresh.status, rooms: fresh.rooms || previous.rooms, updatedAt: fresh.updatedAt || previous.updatedAt } : previous);
        } catch (error) {
          setNotice({ kind: 'error', text: `${t('notice.errorPrefix')}${error?.message ?? error}` });
        }
      };

      const performAction = async (action, extra, labelKey) => {
        if (busy) return;
        if (action === 'refresh') {
          setBusy('refresh');
          await refreshNow();
          setBusy('');
          return;
        }
        setBusy(labelKey || action);
        setNotice(null);
        try {
          const response = await postJson('action', { action, ...(extra || {}) });
          finalizeResponse(response);
          if (response.ok === false) setNotice({ kind: 'error', text: response.message || t('notice.errorPrefix') });
          else if (action === 'reload') setNotice({ kind: 'success', text: t('notice.reloading') });
          else if (response.message) setNotice({ kind: 'success', text: response.message });
        } catch (error) {
          setNotice({ kind: 'error', text: `${t('notice.errorPrefix')}${error?.message ?? error}` });
        } finally {
          setBusy('');
        }
      };

      const save = async () => {
        if (busy || !data || !draft) return;
        const built = buildPatch(data, draft);
        if (built.errors.length) { setNotice({ kind: 'error', text: built.errors.join('；') }); return; }
        if (Object.keys(built.patch).length === 0) { setNotice({ kind: 'info', text: t('notice.nothing') }); return; }
        setBusy('save');
        setNotice(null);
        try {
          const response = await postJson('settings', { patch: built.patch });
          if (response.state) { setData(response.state); setDraft(toDraft(response.state)); }
          setNotice({ kind: 'success', text: response.message || t('notice.saved') });
        } catch (error) {
          setNotice({ kind: 'error', text: `${t('notice.errorPrefix')}${error?.message ?? error}` });
        } finally { setBusy(''); }
      };

      const clearSecret = async (field) => {
        if (busy) return;
        if (dirtyKeysOf(dataRef.current, draftRef.current).length) {
          setNotice({ kind: 'error', text: t('notice.unsavedBlock') });
          return;
        }
        if (typeof window !== 'undefined' && !window.confirm(tf(t, 'secret.clearConfirm', { label: field.label }))) return;
        setBusy('save');
        setNotice(null);
        try {
          const response = await postJson('settings', { clearSecrets: [field.key] });
          if (response.state) { setData(response.state); setDraft(toDraft(response.state)); }
          setNotice({ kind: 'success', text: tf(t, 'notice.cleared', { label: field.label }) });
        } catch (error) {
          setNotice({ kind: 'error', text: `${t('notice.errorPrefix')}${error?.message ?? error}` });
        } finally { setBusy(''); }
      };

      if (!data) {
        return h('div', { className: `bl-root${embedded ? ' bl-root--settings' : ' bl-root--main'}` },
          h('style', null, CSS),
          h('div', { className: embedded ? 'bl-content bl-content--settings' : 'bl-content' },
            loadError
              ? h('div', { className: 'bl-card bl-load-state' },
                h('h2', { className: 'bl-page-title' }, t('loadFailed')),
                h('p', { className: 'bl-alert bl-alert--error' }, loadError),
                h(Button, { onClick: () => { setLoadError(''); fullReload(); } }, t('retry'))
              )
              : h('div', { className: 'bl-card bl-load-state' }, h(Spinner), h('span', null, t('loading')))
          )
        );
      }

      const activeGroup = data.schema.groups.find((group) => group.id === tab) || data.schema.groups[0];
      const dirtyKeys = dirtyKeysOf(data, draft);
      const dirtyCount = dirtyKeys.length;
      const status = data.status;
      const onFieldChange = (key, value) => setDraft((previous) => ({ ...previous, [key]: value }));
      const switchRoom = async () => {
        const roomId = String(roomInput || '').trim();
        if (!roomId || dirtyCount > 0) return;
        await performAction('start', { roomId }, 'switch');
      };
      const startStopKey = status.active ? 'stop' : 'start';

      return h('div', { className: `bl-root${embedded ? ' bl-root--settings' : ' bl-root--main'}` },
        h('style', null, CSS),
        h('div', { className: embedded ? 'bl-content bl-content--settings' : 'bl-content' },
          h('header', { className: 'bl-hero' },
            h('div', { className: 'bl-hero-copy' },
              h('div', { className: 'bl-brand-row' },
                h('span', { className: 'bl-brand-mark', 'aria-hidden': 'true' }, h(LiveGlyph, { size: 24 })),
                h('div', null,
                  h('h2', { className: 'bl-page-title' }, t('title')),
                  h('p', { className: 'bl-page-subtitle' }, t('subtitle'))
                )
              )
            ),
            h('div', { className: 'bl-hero-actions' },
              h(Button, { variant: 'secondary', busy: busy === 'refresh', disabled: Boolean(busy), onClick: () => performAction('refresh') }, t('refresh')),
              h(Button, {
                variant: status.active ? 'danger' : 'primary', busy: busy === startStopKey,
                disabled: Boolean(busy) || (!status.active && dirtyCount > 0),
                title: !status.active && dirtyCount > 0 ? t('notice.unsavedBlock') : undefined,
                onClick: () => performAction(startStopKey),
              }, busy === startStopKey ? t(status.active ? 'stopping' : 'starting') : t(status.active ? 'stop' : 'start'))
            )
          ),
          h(Notice, { notice, onClose: () => setNotice(null) }),
          h(StatusCard, {
            data, t, busy, onAction: (action) => performAction(action), roomInput, setRoomInput,
          }),
          h(RoomSwitchCard, {
            t, data, busy, roomInput, setRoomInput,
            blocked: dirtyCount > 0,
            onRoomSubmit: switchRoom,
          }),
          h('div', { className: 'bl-groups' },
            h('div', { className: 'bl-tabs', role: 'tablist', 'aria-label': t('title') },
              data.schema.groups.map((group) => {
                const active = group.id === activeGroup.id;
                const groupDirty = group.fields.some((field) => !field.action && entryDirty(field, draft, data.values));
                return h('button', {
                  key: group.id, type: 'button', role: 'tab', id: `bl-tab-${group.id}`,
                  'aria-selected': active ? 'true' : 'false', 'aria-controls': `bl-panel-${group.id}`,
                  tabIndex: active ? 0 : -1,
                  className: `bl-tab${active ? ' is-active' : ''}`,
                  onClick: () => setTab(group.id),
                  onKeyDown: (event) => {
                    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                    const current = data.schema.groups.findIndex((item) => item.id === group.id);
                    const next = (current + (event.key === 'ArrowRight' ? 1 : -1) + data.schema.groups.length) % data.schema.groups.length;
                    setTab(data.schema.groups[next].id);
                    const node = document.getElementById(`bl-tab-${data.schema.groups[next].id}`);
                    if (node) node.focus();
                  },
                }, h('span', { className: 'bl-tab-icon', 'aria-hidden': 'true' }, group.icon), h('span', { className: 'bl-tab-label' }, t(`group.${group.id}.title`)), groupDirty ? h('span', { className: 'bl-tab-dirty', 'aria-hidden': 'true' }) : null);
              })
            ),
            h('div', { className: 'bl-group-panel', role: 'tabpanel', id: `bl-panel-${activeGroup.id}`, 'aria-labelledby': `bl-tab-${activeGroup.id}` },
              h(GroupFields, {
                group: activeGroup, data, draft, t, disabled: Boolean(busy),
                busy, onFieldChange, onAction: (action) => performAction(action), onClearSecret: clearSecret,
              })
            )
          ),
          h('div', { className: 'bl-savebar' },
            h('div', { className: 'bl-save-info' },
              h('strong', { className: dirtyCount ? 'bl-save-unsaved' : 'bl-save-clean' }, dirtyCount ? tf(t, 'save.unsaved', { n: dirtyCount }) : t('save.clean')),
              h('span', { className: 'bl-hint' }, t('save.hint'))
            ),
            h('div', { className: 'bl-save-actions' },
              h(Button, { variant: 'secondary', disabled: Boolean(busy) || !dirtyCount, onClick: () => setDraft(toDraft(data)) }, t('save.discard')),
              h(Button, { variant: 'primary', busy: busy === 'save', disabled: Boolean(busy) || !dirtyCount, onClick: save }, busy === 'save' ? t('save.saving') : t('save.apply'))
            )
          )
        )
      );
    }

    function MainSurface(props) {
      return h(BiliLivePage, { ...props, surface: 'main' });
    }

    function SettingsSurface(props) {
      return h(BiliLivePage, { ...props, surface: 'settings' });
    }

    const CSS = `
.bl-root{font-family:inherit;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55;box-sizing:border-box}
.bl-root *,.bl-root *::before,.bl-root *::after{box-sizing:border-box}
.bl-root--main{height:100%;overflow-y:auto;background:var(--dsw-alias-bg-base)}
.bl-root--settings{width:100%}
.bl-content{width:100%;max-width:1120px;margin:0 auto;padding:26px 28px 42px}
.bl-content--settings{max-width:none;padding:0 0 4px}
.bl-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-bottom:16px}
.bl-brand-row{display:flex;gap:12px;align-items:flex-start}
.bl-brand-mark{width:40px;height:40px;flex:none;display:grid;place-items:center;border-radius:12px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-trajectory-accent);border:1px solid var(--dsw-alias-border-l2)}
.bl-page-title{margin:0;font-size:20px;line-height:26px;font-weight:600;letter-spacing:-.01em;color:var(--dsw-alias-label-primary)}
.bl-page-subtitle{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:19px;max-width:680px}
.bl-hero-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.bl-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:32px;padding:5px 12px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-weight:500;line-height:20px;cursor:pointer;transition:background-color .14s ease,border-color .14s ease,opacity .14s ease}
.bl-btn:focus-visible,.bl-input:focus-visible,.bl-tab:focus-visible,.bl-switch:focus-visible,.bl-link-btn:focus-visible,.bl-history-chip:focus-visible,.bl-notice-close:focus-visible{outline:2px solid var(--dsw-alias-trajectory-accent);outline-offset:2px}
.bl-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.bl-btn:disabled{opacity:.48;cursor:not-allowed}
.bl-btn--primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);border-color:transparent}
.bl-btn--primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.bl-btn--secondary{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l3)}
.bl-btn--secondary:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l4)}
.bl-btn--danger{background:transparent;border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-state-error-primary)}
.bl-btn--danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger);border-color:var(--dsw-alias-state-error-secondary)}
.bl-spinner{width:12px;height:12px;flex:none;border-radius:50%;border:1.7px solid currentColor;border-top-color:transparent;display:inline-block;animation:bl-spin .8s linear infinite}
@keyframes bl-spin{to{transform:rotate(360deg)}}
.bl-card{width:100%;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:16px;margin:0 0 14px}
.bl-load-state{margin-top:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.bl-section-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.bl-section-head--compact{margin-bottom:10px}
.bl-section-title-wrap{min-width:0}
.bl-section-eyebrow{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:5px}
.bl-section-title{margin:0;font-size:15px;line-height:22px;font-weight:600;display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-primary)}
.bl-section-title-wrap .bl-section-title{margin:0}
.bl-inline-icon{font-size:15px;line-height:1}
.bl-status-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dsw-alias-label-tertiary)}
.bl-status-dot.is-live{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-success-primary) 18%,transparent)}
.bl-status-updated{margin:4px 0 0}
.bl-pill{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:1px 8px;font-size:11px;line-height:18px;font-weight:500;border:1px solid transparent;white-space:nowrap}
.bl-pill--neutral{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);border-color:var(--dsw-alias-border-l2)}
.bl-pill--success{background:var(--dsw-alias-state-success-tertiary);color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,transparent)}
.bl-pill--warning{background:color-mix(in srgb,var(--dsw-static-amber-500) 15%,transparent);color:var(--dsw-alias-label-primary);border-color:color-mix(in srgb,var(--dsw-static-amber-500) 35%,transparent)}
.bl-pill--live{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,transparent)}
.bl-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.bl-status-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:8px;margin:4px 0 10px}
.bl-metric{min-width:0;display:flex;flex-direction:column;gap:1px;padding:8px 10px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.bl-metric-label{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}
.bl-metric-value{font-weight:600;font-size:13px;line-height:19px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.bl-metric-sub{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.bl-tone-success{color:var(--dsw-alias-state-success-primary)}
.bl-tone-warning{color:var(--dsw-static-amber-600)}
.bl-memory-line{display:flex;gap:8px;align-items:baseline;min-width:0;padding:8px 10px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);margin-bottom:8px}
.bl-memory-label{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px}
.bl-memory-text{min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bl-monitor{border-top:1px solid var(--dsw-alias-border-l2);padding-top:10px;margin-top:2px}
.bl-monitor-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:5px}
.bl-monitor-title{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.bl-monitor-time{font-size:11px;color:var(--dsw-alias-label-tertiary)}
.bl-meters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.bl-meter{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px;align-items:center;min-width:0}
.bl-meter-label{font-size:11px;color:var(--dsw-alias-label-secondary)}
.bl-meter-track{height:5px;border-radius:999px;overflow:hidden;background:var(--dsw-alias-border-l2);min-width:24px}
.bl-meter-fill{height:100%;border-radius:inherit;transition:width .25s ease}
.bl-meter-fill--speech{background:var(--dsw-static-blue-500)}
.bl-meter-fill--singing{background:var(--dsw-static-amber-500)}
.bl-meter-fill--music{background:var(--dsw-static-violet-400)}
.bl-meter-number{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;min-width:32px;text-align:right}
.bl-alert{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;padding:8px 10px;border-radius:9px;font-size:12px;line-height:18px;margin:0 0 10px;overflow-wrap:anywhere}
.bl-alert--error{background:var(--dsw-alias-interactive-bg-hover-danger);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 32%,transparent);color:var(--dsw-alias-state-error-primary)}
.bl-alert--success{background:var(--dsw-alias-state-success-tertiary);border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,transparent);color:var(--dsw-alias-label-primary)}
.bl-alert--info{background:var(--dsw-alias-bg-module-platform);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.bl-notice{align-items:center;justify-content:space-between;margin:0 0 12px;padding:9px 12px}
.bl-notice-text{flex:1;min-width:0}
.bl-notice-close{flex:none;border:none;background:transparent;color:inherit;font-size:18px;line-height:18px;cursor:pointer;border-radius:6px;padding:0 4px}
.bl-room-row{display:flex;gap:8px;align-items:stretch}
.bl-room-row .bl-input{flex:1;min-width:0}
.bl-room-history{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:9px}
.bl-room-history-label{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-right:2px}
.bl-history-chip{display:inline-flex;align-items:center;gap:5px;max-width:220px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);border-radius:999px;padding:2px 8px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:18px;cursor:pointer}
.bl-history-chip:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.bl-history-chip.is-current{border-color:var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary);font-weight:500}
.bl-history-id{flex:none;font-variant-numeric:tabular-nums}
.bl-history-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bl-room-note{margin-top:10px}
.bl-groups{margin-top:16px}
.bl-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.bl-tab{appearance:none;position:relative;display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:4px 10px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:19px;font-weight:500;cursor:pointer;white-space:nowrap}
.bl-tab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.bl-tab.is-active{background:var(--dsw-alias-button-ghost-active-fill);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}
.bl-tab-icon{font-size:13px;line-height:1}
.bl-tab-dirty{width:6px;height:6px;border-radius:50%;background:var(--dsw-static-amber-500);flex:none}
.bl-group-card{padding:16px}
.bl-group-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px}
.bl-group-title-wrap{display:flex;gap:9px;align-items:flex-start;min-width:0}
.bl-group-icon{font-size:18px;line-height:24px;flex:none}
.bl-group-title{margin:0;font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}
.bl-group-head .bl-hint{margin-top:2px}
.bl-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,228px),1fr));gap:14px 16px;align-items:start}
.bl-field{min-width:0;display:flex;flex-direction:column;gap:6px}
.bl-field--wide{grid-column:1/-1}
.bl-field--switch{flex-direction:column;gap:6px}
.bl-field-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:24px;flex-wrap:wrap}
.bl-field--switch .bl-field-head{flex-wrap:wrap}
.bl-field-label{font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary);min-width:0}
.bl-field--switch .bl-field-label{flex:1}
.bl-field-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.bl-field--switch .bl-field-meta{order:3;flex-basis:100%;justify-content:flex-end}
.bl-dirty-badge{font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;color:var(--dsw-static-amber-600);background:color-mix(in srgb,var(--dsw-static-amber-500) 14%,transparent);white-space:nowrap}
.bl-env-note{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.bl-link-btn{appearance:none;border:none;background:transparent;color:var(--dsw-alias-state-error-primary);font:inherit;font-size:11px;line-height:16px;padding:0 2px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.bl-link-btn:disabled{opacity:.5;cursor:not-allowed}
.bl-input{width:100%;height:34px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:6px 10px;font:inherit;font-size:13px;line-height:20px;outline:none;transition:border-color .14s ease,box-shadow .14s ease}
.bl-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.bl-input:hover:not(:disabled){border-color:var(--dsw-alias-border-l4)}
.bl-input:focus{border-color:var(--dsw-alias-trajectory-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-trajectory-accent) 16%,transparent)}
.bl-input:disabled{opacity:.58;cursor:not-allowed}
.bl-textarea{height:auto;min-height:78px;max-height:320px;resize:vertical;padding:8px 10px;line-height:20px}
.bl-select-wrap{position:relative}
.bl-select{appearance:auto;cursor:pointer;padding-right:8px}
.bl-hint{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:17px}
.bl-field.is-dirty .bl-input{border-color:color-mix(in srgb,var(--dsw-static-amber-500) 60%,var(--dsw-alias-border-l3))}
.bl-switch{appearance:none;position:relative;flex:none;width:36px;height:21px;border-radius:999px;border:none;padding:0;background:var(--dsw-alias-border-l4);cursor:pointer;transition:background-color .16s ease}
.bl-switch.is-on{background:var(--dsw-alias-state-success-primary)}
.bl-switch:disabled{opacity:.5;cursor:not-allowed}
.bl-switch-knob{position:absolute;top:2.5px;left:2.5px;width:16px;height:16px;border-radius:50%;background:var(--dsw-static-neutral-00);box-shadow:0 1px 2px rgb(0 0 0 / .22);transition:transform .16s ease}
.bl-switch.is-on .bl-switch-knob{transform:translateX(15px)}
.bl-action-field{flex-direction:row;align-items:center;justify-content:space-between;gap:14px;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.bl-action-copy{min-width:0}
.bl-action-field .bl-btn{flex:none}
.bl-savebar{position:sticky;bottom:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:16px -24px -24px;padding:12px 24px;background:var(--dsw-alias-bg-layer-2);border-top:1px solid var(--dsw-alias-border-l2)}
.bl-root--main .bl-savebar{margin:16px 0 0;padding:12px 0;background:var(--dsw-alias-bg-base)}
.bl-save-info{display:flex;flex-direction:column;gap:1px;min-width:180px}
.bl-save-unsaved{font-size:13px;font-weight:600;color:var(--dsw-static-amber-600)}
.bl-save-clean{font-size:13px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.bl-save-actions{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.bl-main .bl-card{box-sizing:border-box}
.bl-root--main .bl-card{padding:18px}
.bl-root--main .bl-status-grid{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}
@media (max-width:680px){
  .bl-content{padding:18px 14px 28px}
  .bl-content--settings{padding:0 0 4px}
  .bl-card{padding:13px}
  .bl-root--main .bl-card{padding:13px}
  .bl-hero-actions{width:100%}
  .bl-hero-actions .bl-btn{flex:1}
  .bl-room-row{flex-wrap:wrap}
  .bl-room-row .bl-btn{width:100%}
  .bl-savebar{margin:16px -24px -24px;padding:12px 24px}
  .bl-root--main .bl-savebar{margin:16px 0 0;padding:12px 0}
  .bl-meters{grid-template-columns:1fr;gap:6px}
  .bl-action-field{flex-direction:column;align-items:flex-start}
}
`;

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'bili-live: settings locale dictionaries');
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 20,
          label: () => t('nav'), locale: NS,
        }, SidebarIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
        }, MainSurface));
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: PANEL_ID, order: 70,
          label: () => t('nav'), locale: NS,
        }, SettingsSurface));
      },
    };
  },
});
