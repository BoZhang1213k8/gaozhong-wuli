(function (root) {
  'use strict';

  const models = new WeakSet();
  const fields = Object.freeze([
    'mode', 'setting', 'R1_ohm', 'R2_state', 'R2_ohm', 'G2_S', 'U_V',
    'I0_A', 'I1_A', 'I2_A', 'I3_A', 'U1_V', 'U2_V', 'Req_ohm',
    'P1_W', 'P2_W', 'Psource_W', 'phi_high_V', 'phi_mid_V', 'phi_low_V'
  ]);
  const mainColumns = Object.freeze([
    'record_id', ...fields, 'validity', 'reason', 'data_origin', 'scope'
  ]);
  const sourceColumns = Object.freeze([
    'case_id', 'E_V', 'r_ohm', 'R1_ohm', 'R2_state', 'R2_ohm',
    'U_V', 'I1_A', 'I2_A', 'Itotal_A', 'Req_ohm', 'data_origin', 'scope'
  ]);
  const mainScope = 'steady-ideal-source; fixed-U=12V; not-apparatus';
  const sourceScope = 'separate-source-condition-counterexample; not-fixed-U-trials';
  const boundaryScope = 'boundary-only; not-main-trials';

  function deepFreeze(value) {
    if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
      Object.keys(value).forEach(function (key) {
        deepFreeze(value[key]);
      });
      Object.freeze(value);
    }
    return value;
  }

  function arity(actual, expected) {
    if (actual !== expected) {
      throw new TypeError('Unexpected argument count');
    }
  }

  function csvCell(value) {
    let text = value === null ? '' : String(value);
    if (typeof value === 'string' && /^[=+\-@＝＋－＠−\s\u0000-\u001f\u007f-\u009f]/u.test(text)) {
      text = "'" + text;
    }
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function csv(columns, rows) {
    return '\ufeff' + [columns, ...rows].map(function (row) {
      return row.map(csvCell).join(',');
    }).join('\r\n') + '\r\n';
  }

  const boundaries = deepFreeze({
    'series-open': {
      kind: 'series-open',
      mode: 'series',
      setting: 'open',
      R1_ohm: 4,
      R2_state: 'open',
      R2_ohm: null,
      G2_S: null,
      U_V: 12,
      I0_A: 0,
      I1_A: 0,
      I2_A: 0,
      I3_A: 0,
      U1_V: 0,
      U2_V: 12,
      Req_ohm: null,
      P1_W: 0,
      P2_W: 0,
      Psource_W: 0,
      phi_high_V: 12,
      phi_mid_V: 12,
      phi_low_V: 0,
      source_command_V: 12,
      validity: 'valid_model_state',
      reason: 'open_no_finite_equivalent',
      scope: boundaryScope
    },
    'parallel-short': {
      kind: 'parallel-short',
      mode: 'parallel',
      setting: 0,
      R1_ohm: 6,
      R2_state: 'short',
      R2_ohm: 0,
      G2_S: null,
      U_V: null,
      I0_A: null,
      I1_A: null,
      I2_A: null,
      I3_A: null,
      U1_V: null,
      U2_V: null,
      Req_ohm: null,
      P1_W: null,
      P2_W: null,
      Psource_W: null,
      phi_high_V: null,
      phi_mid_V: null,
      phi_low_V: null,
      source_command_V: 12,
      short_required_V: 0,
      external_Req_ohm: 0,
      validity: 'invalid_model',
      reason: 'ideal_source_short_no_solution',
      scope: boundaryScope
    }
  });

  const sourceExamples = deepFreeze([
    {
      case_id: 'case-1', E_V: 12, r_ohm: 1, R1_ohm: 6,
      R2_state: 'open', R2_ohm: null,
      U_V: 72 / 7, I1_A: 12 / 7, I2_A: 0, Itotal_A: 12 / 7,
      Req_ohm: 6, data_origin: 'simulated', scope: sourceScope
    },
    {
      case_id: 'case-2', E_V: 12, r_ohm: 1, R1_ohm: 6,
      R2_state: 'resistor', R2_ohm: 6,
      U_V: 9, I1_A: 3 / 2, I2_A: 3 / 2, Itotal_A: 3,
      Req_ohm: 3, data_origin: 'simulated', scope: sourceScope
    },
    {
      case_id: 'case-3', E_V: 12, r_ohm: 1, R1_ohm: 6,
      R2_state: 'resistor', R2_ohm: 3,
      U_V: 8, I1_A: 4 / 3, I2_A: 8 / 3, Itotal_A: 4,
      Req_ohm: 2, data_origin: 'simulated', scope: sourceScope
    }
  ]);

  const meters = deepFreeze({
    voltmeter: {
      kind: 'voltmeter',
      Rg_ohm: 30,
      Ig_A: 0.001,
      Ug_V: 0.030,
      range_V: 3,
      range_A: null,
      series_R_ohm: 2970,
      shunt_R_ohm: null,
      total_R_ohm: 3000,
      shunt_I_A: null,
      series_U_V: 2.970,
      validity: 'separate_meter_adaptation'
    },
    ammeter: {
      kind: 'ammeter',
      Rg_ohm: 30,
      Ig_A: 0.001,
      Ug_V: 0.030,
      range_V: null,
      range_A: 0.600,
      series_R_ohm: null,
      shunt_R_ohm: 30 / 599,
      total_R_ohm: 0.050,
      shunt_I_A: 0.599,
      series_U_V: null,
      validity: 'separate_meter_adaptation'
    }
  });

  root.Ch50Lab = deepFreeze({
    model(mode, setting) {
      arity(arguments.length, 2);
      const series = mode === 'series';
      if (mode !== 'series' && mode !== 'parallel') {
        throw new TypeError('Invalid model mode');
      }
      const allowed = series ? [0, 2, 4, 6, 8] : ['open', 24, 12, 6, 3];
      if (!allowed.includes(setting)) {
        throw new TypeError('Invalid model setting');
      }
      // Both signed zero inputs describe the same bypass; store only positive zero.
      if (setting === 0) {
        setting = 0;
      }
      const open = setting === 'open';
      const r1 = series ? 4 : 6;
      const r2 = open ? null : setting;
      const g2 = series ? null : (open ? 0 : 1 / r2);
      const i1 = series ? 12 / (r1 + r2) : 2;
      const i2 = series ? i1 : 12 * g2;
      const total = series ? i1 : i1 + i2;
      const u1 = series ? r1 * i1 : 12;
      const u2 = series ? r2 * i2 : 12;
      const result = deepFreeze({
        mode: mode,
        setting: setting,
        R1_ohm: r1,
        R2_state: open ? 'open' : (setting === 0 ? 'bypassed' : 'resistor'),
        R2_ohm: r2,
        G2_S: g2,
        U_V: 12,
        I0_A: total,
        I1_A: i1,
        I2_A: i2,
        I3_A: total,
        U1_V: u1,
        U2_V: u2,
        Req_ohm: series ? r1 + r2 : 12 / total,
        P1_W: series ? i1 * i1 * r1 : 12 * i1,
        P2_W: series ? i2 * i2 * r2 : 12 * i2,
        Psource_W: 12 * total,
        phi_high_V: 12,
        phi_mid_V: series ? u2 : 12,
        phi_low_V: 0,
        validity: 'valid_model_state'
      });
      models.add(result);
      return result;
    },

    boundary(kind) {
      arity(arguments.length, 1);
      if (kind !== 'series-open' && kind !== 'parallel-short') {
        throw new TypeError('Invalid boundary kind');
      }
      return boundaries[kind];
    },

    sourceCases() {
      arity(arguments.length, 0);
      return sourceExamples;
    },

    sourceCSV() {
      arity(arguments.length, 0);
      return csv(sourceColumns, sourceExamples.map(function (example) {
        return sourceColumns.map(function (column) {
          return example[column];
        });
      }));
    },

    meter(kind) {
      arity(arguments.length, 1);
      if (kind !== 'voltmeter' && kind !== 'ammeter') {
        throw new TypeError('Invalid meter kind');
      }
      return meters[kind];
    },

    toCSV(records) {
      arity(arguments.length, 1);
      if (!Array.isArray(records) || Object.getPrototypeOf(records) !== Array.prototype) {
        throw new TypeError('Expected a plain records array');
      }
      const length = Object.getOwnPropertyDescriptor(records, 'length').value;
      if (Reflect.ownKeys(records).length !== length + 1) {
        throw new TypeError('Records array must have no holes or extra properties');
      }
      const ids = new Set();
      const rows = [];
      for (let index = 0; index < length; index += 1) {
        const entry = Object.getOwnPropertyDescriptor(records, String(index));
        if (!entry || !Object.prototype.hasOwnProperty.call(entry, 'value')) {
          throw new TypeError('Records array must contain only data entries');
        }
        const record = entry.value;
        if (record === null || typeof record !== 'object') {
          throw new TypeError('Expected a plain record');
        }
        const prototype = Object.getPrototypeOf(record);
        if (prototype !== Object.prototype && prototype !== null) {
          throw new TypeError('Invalid record prototype');
        }
        if (Reflect.ownKeys(record).length !== 3) {
          throw new TypeError('Record must have exactly record_id, model and reason');
        }
        const values = ['record_id', 'model', 'reason'].map(function (key) {
          const descriptor = Object.getOwnPropertyDescriptor(record, key);
          if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
            throw new TypeError('Record fields must be own data properties');
          }
          return descriptor.value;
        });
        const id = values[0];
        const model = values[1];
        const reason = values[2];
        if (typeof id !== 'string' || id.trim() === '' || ids.has(id)) {
          throw new TypeError('Expected a unique nonempty record_id');
        }
        if (typeof reason !== 'string' || !models.has(model)) {
          throw new TypeError('Expected a string reason and a kernel model identity');
        }
        ids.add(id);
        rows.push([
          id,
          ...fields.map(function (field) { return model[field]; }),
          model.validity,
          reason,
          'simulated',
          mainScope
        ]);
      }
      return csv(mainColumns, rows);
    }
  });
}(typeof globalThis !== 'undefined' ? globalThis : this));
/* CH50_KERNEL_END_v1 */

/* CH50_UI_APPEND_v1 — frozen kernel above; UI calls kernel only. */
(function (root) {
  'use strict';
  const sequences = {series: [0, 2, 4, 6, 8, 4], parallel: ['open', 24, 12, 6, 3, 12]};
  const fields = ['mode','setting','R1_ohm','R2_state','R2_ohm','G2_S','U_V','I0_A','I1_A','I2_A','I3_A','U1_V','U2_V','Req_ohm','P1_W','P2_W','Psource_W','phi_high_V','phi_mid_V','phi_low_V'];
  const labels = ['预测','条件','六次观察','重构一','重构二','迁移','纸笔领取'];
  const sections = {};
  ['series','parallel'].forEach(function (mode) {
    sections[mode] = {prediction: null, predictionSeconds: 0, condition: false, rebuild1: null, rebuild2: null, transfer: null, transferAttempts: [], paper: null, continued: false, mediaEnded: false};
  });
  const state = {sections: sections, trials: [], events: [], teacher: false, locked: false, hideConclusions: false, latestSummary: '', questionChain: '', causalVerified: false, completionVerified: false};
  let activeMode = null, activeTrial = null, nextId = 1, doneCore = null, coreGen = null;
  let mediaToken = null, resumed = false, priorNow = performance.now(), previewMode = 'series', previewSetting = 0;
  let currentModel = null, replayId = null, app = null, lesson = null;
  const el = function (id) { return document.getElementById(id); };
  const esc = function (v) { return String(v).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  const fmt = function (v) { return v === null ? 'null（无有限值或不适用，见状态）' : typeof v === 'number' ? Number(v.toPrecision(8)).toString() : String(v); };
  const stamp = function () { return new Date().toISOString(); };
  function event(kind, detail) { state.events.push({kind: kind, at: stamp(), detail: detail || null}); }
  function complete(mode) { return state.trials.filter(function (t) { return t.mode === mode && t.complete; }); }
  function gates(mode) {
    const s = sections[mode];
    return [!!s.prediction, s.condition, complete(mode).length === 6, !!s.rebuild1, !!s.rebuild2, !!s.transfer, !!s.paper];
  }
  function all(mode) { return gates(mode).every(Boolean); }
  function snapshot() {
    return JSON.parse(JSON.stringify({sections: sections, trials: state.trials, events: state.events, teacher: state.teacher, locked: state.locked, hideConclusions: state.hideConclusions, latestSummary: state.latestSummary, questionChain: state.questionChain, gates: {series:gates('series'),parallel:gates('parallel')}, causalVerified:false, completionVerified:false}));
  }
  function download(name, text, mime) {
    const url = URL.createObjectURL(new Blob([text], {type:mime}));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function notice(text) { if (el('ch50-status')) el('ch50-status').textContent = text; }
  function pause(reason) {
    if (resumed) event('effective-time-paused', reason);
    resumed = false;
  }
  function cancel(reason) {
    if (!activeTrial) return;
    activeTrial.cancelReason = reason; activeTrial.endedAt = stamp();
    event('trial-incomplete', activeTrial.record_id); activeTrial = null;
    pause(reason);
  }
  function guardStep(index) {
    const valid = Number.isInteger(index) && index >= 0 && index < 12 ? index : 0;
    if (activeTrial) cancel('navigation');
    pause('navigation');
    if (state.teacher) return valid;
    if (valid > 1 && !all('series')) return 1;
    if (valid > 2 && !all('parallel')) return 2;
    return valid;
  }
  function allowed() {
    return !!activeMode && !state.teacher && coreGen === P.gen && P.i === (activeMode === 'series' ? 1 : 2) && sections[activeMode].mediaEnded;
  }
  function helpOpen() {
    return !!((el('help') && !el('help').hidden) || (el('ch50-help-dialog') && !el('ch50-help-dialog').hidden) || document.querySelector('dialog[open]'));
  }
  function environmentOK() { return document.visibilityState === 'visible' && document.hasFocus() && P.playing && !helpOpen() && !state.teacher; }
  function bind(id, handler) { const node = el(id); if (node) node.addEventListener('click', handler); }
  function ensure() {
    if (app) return;
    app = document.createElement('main'); app.id = 'ch50-app';
    document.body.append(app);
    app.innerHTML = '<header class="ch50-top"><div><div class="ch50-kicker">看见物理 / 11.4 / 本地探究</div><h1>串联电路和并联电路</h1></div><div class="ch50-actions"><button id="ch50-teacher-toggle">进入教师预览</button><button id="ch50-lab-help">探究帮助</button></div></header>' +
      '<section id="ch50-teacher-panel" class="ch50-card" hidden><h2>教师 · 本机预览</h2><p class="ch50-warning">预览不产生学生秒数、有效试次或领取。以下是本机教学控件，不是答案安全权限，也不是全班平台。</p><div class="ch50-toolbar"><label>预览段 <select id="ch50-preview-mode"><option value="series">A 串联</option><option value="parallel">B 并联</option></select></label><label><input type="checkbox" id="ch50-lock-r2"> 锁定 R₂</label><label><input type="checkbox" id="ch50-hide-conclusions"> 隐藏结论与方程</label></div><label>本机问题链<textarea id="ch50-question-chain"></textarea></label><button id="ch50-chain-save">保存本机问题链</button><p id="ch50-local-distribution"></p></section>' +
      '<section id="ch50-content"></section><p id="ch50-status" role="status" aria-live="polite"></p>' +
      '<footer class="ch50-card"><div class="ch50-actions"><button id="ch50-main-csv">下载完整主记录 CSV</button><button id="ch50-trace-json">下载全部留痕 JSON</button><a class="ch50-link" href="paper.html" target="_blank">两张纸笔任务</a><a class="ch50-link" href="handfill.html" target="_blank">空白手填单</a></div><label>最新总结（只进 JSON，不覆盖首次理由）<textarea id="ch50-latest-summary"></textarea></label><p class="ch50-muted">确定性稳态模拟，非装置实测。有效秒只用于过程门槛，不是电路物理时间。正式课标、版权授权、人工听审、实机投影、无障碍弱网离线与自然班教学成效待验；不授分、不登记。</p></footer>' +
      '<section id="ch50-help-dialog" role="dialog" aria-modal="true" aria-label="探究帮助" class="ch50-card" hidden><h2>探究帮助</h2><p>先完整听完本段媒体，再开始30有效秒预测。保存首次判断后确认条件，只改变R₂，按指定顺序手动完成六次观察。每次4有效秒，取消与离拍保留原ID空档。完成两份重构、两数迁移和10分钟纸笔领取。</p><p>隐藏页面、失焦、暂停或任一帮助均停止积秒，关闭后点击“显式恢复有效计时”。原生播放器始终在底部。</p><button id="ch50-help-close">关闭帮助</button></section>';
    bind('ch50-main-csv', function () {
      const rows = state.trials.filter(function (t) { return t.complete; }).map(function (t) { return {record_id:t.record_id, model:t.model, reason:t.reason}; });
      download('ch50-main.csv', root.Ch50Lab.toCSV(rows), 'text/csv;charset=utf-8');
    });
    bind('ch50-trace-json', function () { download('ch50-trace.json', JSON.stringify(snapshot(), null, 2), 'application/json'); });
    el('ch50-latest-summary').addEventListener('input', function (e) { state.latestSummary = e.target.value; });
    bind('ch50-lab-help', function () { pause('lab-help'); el('ch50-help-dialog').hidden = false; el('ch50-help-close').focus(); });
    bind('ch50-help-close', function () { el('ch50-help-dialog').hidden = true; pause('help-closed-explicit-resume-required'); notice('帮助已关闭，请显式恢复有效计时。'); });
    bind('ch50-teacher-toggle', function () {
      cancel('teacher-preview'); pause('teacher-preview'); state.teacher = !state.teacher;
      el('ch50-teacher-panel').hidden = !state.teacher;
      el('ch50-teacher-toggle').textContent = state.teacher ? '退出教师预览' : '进入教师预览';
      event('teacher-preview', state.teacher);
      if (state.teacher) { previewMode = activeMode || 'series'; previewSetting = sequences[previewMode][0]; el('ch50-preview-mode').value = previewMode; renderCore(previewMode); }
      else { const target = !all('series') ? 1 : !all('parallel') ? 2 : Math.min(P.i,11); seek(target, false); }
    });
    el('ch50-preview-mode').addEventListener('change', function (e) { previewMode = e.target.value; previewSetting = sequences[previewMode][0]; renderCore(previewMode); });
    el('ch50-lock-r2').addEventListener('change', function (e) { state.locked = e.target.checked; const c = el('ch50-r2'); if (c) c.disabled = state.locked || !!activeTrial; });
    el('ch50-hide-conclusions').addEventListener('change', function (e) { state.hideConclusions = e.target.checked; applyConclusionVisibility(); });
    try { state.questionChain = localStorage.getItem('ch50:teacher:questionChain') || ''; } catch (e) { event('local-storage-unavailable', e.name); }
    el('ch50-question-chain').value = state.questionChain;
    bind('ch50-chain-save', function () { state.questionChain = el('ch50-question-chain').value; try { localStorage.setItem('ch50:teacher:questionChain', state.questionChain); notice('已保存本机问题链。'); } catch (e) { event('local-storage-failed', e.name); notice('本机保存失败，请下载JSON留存。'); } });
    // The engine disables its play toggle while an ask waits. Keep the native button usable here.
    el('bPlay').addEventListener('click', function (e) { if (activeMode && P.waiting) { e.stopImmediatePropagation(); setPlaying(!P.playing); if (!P.playing) pause('native-player-pause'); } }, true);
    document.addEventListener('keydown', function (e) {
      if (activeMode && P.waiting && e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); setPlaying(!P.playing); if (!P.playing) pause('native-keyboard-pause'); }
      if (e.key === '?' || e.code === 'Slash' && e.shiftKey) pause('native-help');
    }, true);
    el('bHelp').addEventListener('click', function () { pause('native-help'); }, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause('hidden'); });
    root.addEventListener('blur', function () { pause('blur'); });
    new MutationObserver(function () { if (helpOpen()) pause('help'); }).observe(el('help'), {attributes:true, attributeFilter:['hidden']});
    root.addEventListener('resize', resizeQuiz); resizeQuiz();
  }
  function resizeQuiz() { document.documentElement.style.setProperty('--ch50-quiz-scale', String(Math.min(innerWidth,1200)/1600)); }
  function applyConclusionVisibility() {
    app.querySelectorAll('.ch50-conclusion').forEach(function (n) { n.hidden = state.hideConclusions; });
  }
  function distribution() {
    const choices = {};
    ['series','parallel'].forEach(function (mode) { const p = sections[mode].prediction; choices[mode] = p ? p.choice : '未提交'; });
    el('ch50-local-distribution').textContent = '本机分布（仅此会话）：A '+choices.series+'；B '+choices.parallel+'；完整 '+state.trials.filter(function(t){return t.complete;}).length+'，不完整 '+state.trials.filter(function(t){return !t.complete;}).length+'。';
  }
  function core(mode, done) {
    ensure(); cancel('remount'); pause('remount');
    activeMode = mode; coreGen = P.gen; doneCore = done; replayId = null;
    const generation = P.gen, audio = P.audio;
    mediaToken = {generation:generation, mode:mode, audio:audio, coverage:0, lastTime:0, lastWall:performance.now(), began:false};
    if (audio) {
      const token = mediaToken;
      audio.addEventListener('timeupdate', function () {
        if (mediaToken !== token || P.gen !== generation || P.audio !== audio) return;
        const now = performance.now(), delta = audio.currentTime-token.lastTime, elapsed = (now-token.lastWall)/1000;
        if (!token.began && audio.currentTime <= .5 && !audio.paused) token.began = true;
        if (token.began && !audio.seeking && delta > 0 && delta <= elapsed*audio.playbackRate+.45 && !P.afail) token.coverage += delta;
        token.lastTime = audio.currentTime; token.lastWall = now;
      });
      audio.addEventListener('seeking', function () { if (mediaToken === token && audio.currentTime > .5) { token.began = false; token.coverage = 0; } });
      audio.addEventListener('ended', function (e) {
        if (mediaToken !== token || generation !== P.gen || audio !== P.audio || state.teacher || !e.isTrusted || !audio.ended || !token.began || token.coverage < audio.duration-.65) return;
        sections[mode].mediaEnded = true; event('real-media-ended', {mode:mode,coverage:token.coverage,duration:audio.duration});
        renderCore(mode); notice('媒体已真实播放结束；请显式恢复，开始预测有效计时。');
      });
    }
    renderCore(state.teacher ? previewMode : mode);
  }
  function scaffold(mode) {
    const name = mode === 'series' ? 'A · 一条回路中的电流' : 'B · 接入第二条支路';
    document.body.classList.remove('ch50-quiz');
    el('ch50-content').innerHTML = '<div class="ch50-layout"><section class="ch50-card ch50-science"><div class="ch50-kicker">'+(state.teacher?'教师预览 / 无学生记录':'观察 → 证据 → 解释')+'</div><h2 id="ch50-section-title">'+name+'</h2><div id="ch50-science-content"></div></section><aside class="ch50-card"><ol id="ch50-gates" class="ch50-gates"></ol><div id="ch50-gate-panel"></div><p id="ch50-timer" aria-live="off"></p><button id="ch50-resume">显式恢复有效计时</button></aside></div>';
    bind('ch50-resume', function () { if (!allowed() || !environmentOK()) { notice('请在前台、关闭帮助并让底部播放器处于播放状态，再显式恢复。'); return; } resumed = true; priorNow = performance.now(); event('effective-time-resumed', activeMode); notice('有效计时已恢复。'); });
  }
  function renderCore(mode) {
    ensure(); scaffold(mode); distribution();
    const s = sections[mode], reveal = state.teacher || !!s.prediction && s.condition;
    el('ch50-gates').innerHTML = labels.map(function (label,i) { return '<li class="'+(gates(mode)[i]?'ch50-pass':'')+'">'+(i+1)+' '+label+'</li>'; }).join('');
    if (!reveal) {
      currentModel = null;
      el('ch50-science-content').innerHTML = '<div class="ch50-note"><p>先保留自己的判断，科学读数与校正式将在预测、条件确认后显示。</p><p>当前没有电路示数或结论图。请听完本段媒体，再完成右侧预测。</p></div><p class="ch50-muted">'+(mode==='series'?'只有一条回路，只改变第二个电阻。':'第二支路可断开或接入电阻，只改变第二支路。')+'</p>';
    } else {
      const list = sequences[mode].slice(0,5), completed = complete(mode), next = sequences[mode][completed.length];
      let setting = state.teacher ? previewSetting : next === undefined ? list[0] : next;
      if (activeTrial && activeTrial.mode === mode) setting = activeTrial.model.setting;
      el('ch50-science-content').innerHTML = '<p class="ch50-note">固定端电压12 V；R₁='+ (mode==='series'?'4':'6')+' Ω；恒温欧姆电阻、理想导线/观察表，源内阻0。静态稳态，不研究接通瞬态。</p><div class="ch50-toolbar"><label>唯一控制 R₂ <select id="ch50-r2">'+list.map(function (v) { return '<option value="'+v+'"'+(v===setting?' selected':'')+'>'+ (v==='open'?'open · 支路断开':v+' Ω')+'</option>'; }).join('')+'</select></label><span id="ch50-next-setting"></span></div><div class="ch50-scroll"><svg id="ch50-geometry" viewBox="0 0 1200 760" role="img" aria-label="电路、同尺度读数、功率、电势与完整试次散点"></svg></div><details id="ch50-equations" class="ch50-conclusion"><summary>条件下的守恒关系与等效推导</summary><p>'+ (mode==='series'?'稳态电荷不积累：I₀=I₁=I₂=I₃；U=U₁+U₂；R等效=R₁+R₂；P源=P₁+P₂。R₂>0时 U₁/U₂=R₁/R₂。':'同两节点：U₁=U₂=U；I₀=I₃=I₁+I₂；1/R等效=1/R₁+G₂。两支路有限正电阻时R等效严格小于每一支路；open时R等效=R₁。')+'</p></details><h3>完整试次（预览和取消均不入表）</h3><div class="ch50-scroll" id="ch50-trials"></div><label>按原ID回看 <select id="ch50-replay"><option value="">实时预览</option>'+completed.map(function (t) { return '<option value="'+t.record_id+'">'+t.record_id+' / R₂='+t.model.setting+'</option>'; }).join('')+'</select></label><div id="ch50-supplement"></div>';
      el('ch50-r2').disabled = state.locked || !!activeTrial;
      el('ch50-r2').addEventListener('change', function (e) { replayId = null; el('ch50-replay').value = ''; const value = e.target.value === 'open' ? 'open' : Number(e.target.value); if (state.teacher) previewSetting = value; currentModel = root.Ch50Lab.model(mode,value); drawScience(currentModel); updateNext(mode); });
      el('ch50-replay').addEventListener('change', function (e) { replayId = e.target.value || null; const t = completed.find(function (row) { return row.record_id === replayId; }); if (t) { currentModel = t.model; el('ch50-r2').value=String(t.model.setting); } else { const v=el('ch50-r2').value; currentModel=root.Ch50Lab.model(mode,v==='open'?'open':Number(v)); } drawScience(currentModel); updateNext(mode); });
      currentModel = root.Ch50Lab.model(mode,setting); drawScience(currentModel); renderTable(mode); updateNext(mode);
      if (mode === 'parallel' && completed.length === 6) renderSource();
    }
    renderGate(mode); applyConclusionVisibility(); updateTimer();
  }
  function updateNext(mode) {
    const n = complete(mode).length, next = sequences[mode][n];
    if (el('ch50-next-setting')) el('ch50-next-setting').textContent = state.teacher ? '教师预览，不进入试次' : n===6?'六次已完整保留':'第 '+(n+1)+' / 6 次指定 R₂='+next+(next==='open'?'':' Ω');
    if (el('ch50-trial-start')) el('ch50-trial-start').disabled = state.teacher || !!activeTrial || n===6 || !currentModel || currentModel.setting !== next || !!replayId;
  }
  function renderGate(mode) {
    const node = el('ch50-gate-panel'), s = sections[mode], count = complete(mode).length;
    if (state.teacher) { node.innerHTML = '<h3>只读教师预览</h3><p>可切换R₂、锁参、隐藏结论；不能生成学生留痕。退出后返回学生未完成的段。</p>'; return; }
    if (!s.mediaEnded) { node.innerHTML = '<h3>先听本段媒体</h3><p>须从头真实播放至结束。seek、深链、静态帧和音频故障不代替媒体结束。</p>'; return; }
    if (!s.prediction) {
      node.innerHTML = '<h3>1 · 保留首次预测</h3><p>'+ (mode==='series'?'同一稳态，从R₁前到R₂后，电流会逐段变小吗？':'R₂由open改为6 Ω，原支路电流会怎样？你把电源当成了什么？')+'</p><label>判断<select id="ch50-predict-choice"><option value="">请选择</option>'+ (mode==='series'?['逐段变小','处处相同','不确定']:['变小','不变','不确定']).map(function (v) { return '<option>'+v+'</option>'; }).join('')+'</select></label><label>首次理由<textarea id="ch50-predict-reason"></textarea></label><button id="ch50-predict-save" class="ch50-primary">保存首次预测（不评正误）</button>';
      bind('ch50-predict-save', function () { const choice=el('ch50-predict-choice').value, reason=el('ch50-predict-reason').value; if (!allowed() || s.predictionSeconds<30 || !choice || !reason.trim()) { event('prediction-rejected',{mode:mode,choice:choice,reason:reason,effectiveSeconds:s.predictionSeconds}); notice('需至少30真实有效秒、判断和非空首次理由。'); return; } s.prediction=Object.freeze({choice:choice,reason:reason,at:stamp(),effectiveSeconds:s.predictionSeconds}); event('prediction-saved',mode); pause('prediction-saved'); renderCore(mode); });
    } else if (!s.condition) {
      node.innerHTML = '<h3>2 · 确认固定条件</h3><p>首次理由：'+esc(s.prediction.reason)+'</p><label><input id="ch50-condition-confirm" type="checkbox"> 我确认U=12 V严格固定，R₁='+ (mode==='series'?'4':'6')+' Ω固定；恒温欧姆电阻、理想导线/观察表、源内阻0、稳态；只改变R₂。</label><button id="ch50-condition-save">确认条件</button>';
      bind('ch50-condition-save', function () { if (!allowed() || !el('ch50-condition-confirm').checked) { event('condition-rejected',mode); return notice('请先确认条件。'); } s.condition=true; event('condition-confirmed',mode); renderCore(mode); });
    } else if (count<6) {
      node.innerHTML = '<h3>3 · 六次手动观察</h3><p>顺序 '+sequences[mode].join(' / ')+'。每次4真实有效秒。其它合法设置仅预览。</p><div class="ch50-actions"><button id="ch50-trial-start" class="ch50-primary">开始本次4秒观察</button><button id="ch50-trial-cancel">取消本次</button><button id="ch50-trial-reset">重置当前观察</button></div><p>取消、重置、离拍保留不完整ID；完成记录永不清除。</p>';
      bind('ch50-trial-start', function () {
        if (!allowed() || !environmentOK() || !resumed || activeTrial || replayId || !currentModel || currentModel.setting!==sequences[mode][complete(mode).length]) return notice('请选本次指定设置，并显式恢复有效计时。');
        activeTrial={record_id:'ch50-'+String(nextId++).padStart(3,'0'),mode:mode,model:currentModel,reason:s.prediction.reason,effectiveSeconds:0,complete:false,startedAt:stamp()};
        priorNow = performance.now();
        state.trials.push(activeTrial); event('trial-started',activeTrial.record_id); el('ch50-r2').disabled=true; updateNext(mode);
      });
      bind('ch50-trial-cancel', function () { cancel('cancel'); renderCore(mode); });
      bind('ch50-trial-reset', function () { cancel('reset'); event('observation-reset',mode); renderCore(mode); });
      updateNext(mode);
    } else if (!s.rebuild1 || !s.rebuild2) {
      const n=s.rebuild1?2:1, key='rebuild'+n;
      const prompt=mode==='series' ? n===1?'引用R₂=2、6 Ω的原ID，逐行比较I₀/I₁/I₂/I₃；若稳态电流不相等，某处电荷会怎样？':'引用原ID写U₁+U₂与P₁+P₂，区分分压/能量转化与电流；说明R₂=0时局部零压与非零回路流。对照首次理由。' : n===1?'引用open、6、3 Ω原ID，依据真实节点写主干与支路电流关系，解释为什么不是固定总流分蛋糕。':'比较R等效、U、I₁和总流，写固定U/理想源/稳态前提；用独立有内阻反例解释为何不能推广到所有电池。';
      node.innerHTML='<h3>'+(n+3)+' · 独立重构'+n+'</h3><p>'+prompt+'</p><p class="ch50-muted">首次理由：'+esc(s.prediction.reason)+'</p><label>证据ID、方程与解释<textarea id="ch50-'+key+'"></textarea></label><button id="ch50-'+key+'-save">保存不可覆盖重构'+n+'</button>';
      bind('ch50-'+key+'-save',function(){const text=el('ch50-'+key).value; if(!allowed()||!text.trim())return notice('请写独立解释与原ID，非空只作过程留痕。'); if(n===2&&text.trim()===s.rebuild1.text.trim())return notice('第二份重构需独立解释，不能重复第一份原文。'); s[key]=Object.freeze({text:text,at:stamp()});event(key+'-saved',mode);renderCore(mode);});
    } else if (!s.transfer) {
      node.innerHTML='<h3>6 · 新条件迁移</h3><p>'+ (mode==='series'?'独立新条件：U=10 V，R₁=2 Ω，R₂=3 Ω串联。求电流I和U₂。':'独立新条件：U=9 V，R₁=6 Ω，R₂=3 Ω并联。求原支路I₁和总流I总。')+'</p><label>'+ (mode==='series'?'I / A':'I₁ / A')+'<input id="ch50-transfer-first" type="number" step="any"></label><label>'+ (mode==='series'?'U₂ / V':'I总 / A')+'<input id="ch50-transfer-second" type="number" step="any"></label><label>条件、节点/守恒与列式理由<textarea id="ch50-transfer-reason"></textarea></label><button id="ch50-transfer-save">保存迁移尝试</button><p>所有错误尝试原样保留。数值匹配不认证理解。</p>';
      bind('ch50-transfer-save',function(){ if(!allowed())return; const a=el('ch50-transfer-first').value,b=el('ch50-transfer-second').value,reason=el('ch50-transfer-reason').value;
        const targets=mode==='series'?[2,6]:[1.5,4.5], values=[Number(a),Number(b)];
        const outcomes=[a,b].map(function(raw,i){return raw.trim()===''?'empty':!Number.isFinite(values[i])?'nonfinite':values[i]===0?'zero':Math.abs(values[i]-targets[i])/targets[i]<=1e-6?'numeric_match':'mismatch';});
        const attempt={first:a,second:b,reason:reason,outcomes:outcomes,at:stamp(),numericMatch:outcomes.every(function(x){return x==='numeric_match';}),reasonPresent:!!reason.trim()};
        s.transferAttempts.push(attempt);event('transfer-attempt',attempt);
        if(attempt.numericMatch&&attempt.reasonPresent){s.transfer=Object.freeze(attempt);renderCore(mode);notice('数值匹配、理由已留痕；科学推理仍由教师核验。');}else notice('未放行：'+outcomes.join(' / ')+(reason.trim()?'':' / 理由为空')+'。请检查列式，原尝试已保留。');
      });
    } else if (!s.paper) {
      node.innerHTML='<h3>7 · 领取本段10分钟纸笔</h3><p>基础6分钟 + 提升4分钟。领取不是写完，不自动授分。</p><button id="ch50-paper-claim">领取'+ (mode==='series'?'A':'B')+'纸笔任务</button>';
      bind('ch50-paper-claim',function(){if(!allowed())return; s.paper={at:stamp(),minutes:10,foundationMinutes:6,extensionMinutes:4,completed:false};event('paper-claimed',mode);renderCore(mode);root.open('paper.html#'+(mode==='series'?'A':'B'),'_blank','noopener');});
    } else {
      node.innerHTML='<h3>本段7项过程留痕已齐</h3><p>理由与纸笔仍待教师核验；不认证因果理解或完成。</p><button id="ch50-continue" class="ch50-primary">继续下一拍</button>';
      bind('ch50-continue',function(){if(!allowed()||!all(mode))return; s.continued=true;event('section-continued',mode);pause('continue');const done=doneCore;activeMode=null;if(done)done();});
    }
  }
  function tick() {
    const now=performance.now(), delta=(now-priorNow)/1000; priorNow=now;
    if (activeMode && coreGen!==P.gen) { cancel('left-beat'); pause('left-beat'); activeMode=null; }
    if (!environmentOK()) pause('environment');
    if (allowed() && resumed && environmentOK() && delta>=0 && delta<=.5) {
      const s=sections[activeMode];
      if(!s.prediction) s.predictionSeconds+=delta;
      if(activeTrial){activeTrial.effectiveSeconds+=delta;if(activeTrial.effectiveSeconds>=4){activeTrial.complete=true;activeTrial.endedAt=stamp();event('trial-complete',activeTrial.record_id);activeTrial=null;pause('trial-complete');renderCore(activeMode);}}
    }
    updateTimer(); setTimeout(tick,100);
  }
  function updateTimer(){ if(!el('ch50-timer'))return; const mode=state.teacher?previewMode:activeMode; if(!mode)return; const s=sections[mode]; el('ch50-timer').textContent=state.teacher?'预览 · 不积秒':!s.mediaEnded?'等待真实媒体结束':!s.prediction?'预测 '+s.predictionSeconds.toFixed(1)+' / 30 s':activeTrial?'本次 '+activeTrial.effectiveSeconds.toFixed(1)+' / 4 s':resumed?'有效计时已恢复':'计时暂停 · 需显式恢复'; }
  function renderTable(mode){const rows=complete(mode);el('ch50-trials').innerHTML='<table><thead><tr><th>原ID</th>'+fields.map(function(k){return '<th>'+k+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(t){return '<tr id="ch50-row-'+t.record_id+'"><th>'+t.record_id+'</th>'+fields.map(function(k){return '<td>'+esc(fmt(t.model[k]))+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';}
  function svgText(id,x,y,text,size){return '<text'+(id?' id="'+id+'"':'')+' x="'+x+'" y="'+y+'"'+(size?' style="font-size:'+size+'px"':'')+'>'+esc(text)+'</text>';}
  function svgLine(id,x1,y1,x2,y2,color,width){return '<line'+(id?' id="'+id+'"':'')+' x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+(color||'#303a37')+'" stroke-width="'+(width||3)+'"/>';}
  function svgRect(id,x,y,w,h,color){return '<rect id="'+id+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+(color||'#fffef9')+'" stroke="#303a37" stroke-width="2"/>';}
  function svgNode(id,x,y){return '<circle id="'+id+'" cx="'+x+'" cy="'+y+'" r="5" fill="#303a37"/>';}
  function currentArrow(id,x,y,value,dx,dy){
    if(value===0||value===null)return '';
    const length=value*20,xx=x+dx*length,yy=y+dy*length;
    const bx=xx-dx*7,by=yy-dy*7;
    return svgLine(id,x,y,xx,yy,'#d1741a',3)+'<path id="'+id+'-head" d="M'+xx+' '+yy+' L'+(bx-dy*4)+' '+(by+dx*4)+' L'+(bx+dy*4)+' '+(by-dx*4)+' Z" fill="#d1741a"/>';
  }
  function drawScience(m){
    const a=m.mode==='series'; let svg=svgText('ch50-scene-caption',40,35,(replayId?'原ID回看 '+replayId:state.teacher?'教师预览（无记录）':'实时静态预览（非完整试次）')+' · 正电流箭统一20 px/A');
    if(a){
      svg+=svgLine('ch50-wire-upper',90,130,230,130)+svgLine(null,320,130,440,130)+svgLine(null,530,130,610,130)+svgLine(null,610,130,610,360)+svgLine('ch50-wire-return',610,360,90,360)+svgLine(null,90,130,90,230)+svgLine(null,90,260,90,360);
      svg+=svgLine('ch50-source-positive',70,230,110,230)+svgLine('ch50-source-negative',78,260,102,260)+svgText(null,35,225,'+')+svgText(null,35,275,'−')+svgText(null,115,255,'12 V');
      svg+=svgRect('ch50-r1-body',230,118,90,24)+svgText(null,230,175,'R₁ = 4 Ω');
      svg+=m.R2_state==='bypassed'?svgLine('ch50-r2-bypass',440,130,530,130,'#1f8a5f',5)+svgText(null,430,175,'R₂ = 0 Ω · 局部旁路'):svgRect('ch50-r2-body',440,118,90,24)+svgText(null,440,175,'R₂ = '+fmt(m.R2_ohm)+' Ω');
      svg+=svgNode('ch50-node-high',90,130)+svgNode('ch50-node-mid',380,130)+svgNode('ch50-node-low',610,130);
      svg+=currentArrow('ch50-current-I0',145,130,m.I0_A,1,0)+currentArrow('ch50-current-I1',335,130,m.I1_A,1,0)+currentArrow('ch50-current-I2',540,130,m.I2_A,1,0)+currentArrow('ch50-current-I3',480,360,m.I3_A,-1,0);
      svg+=svgText(null,135,95,'I₀ '+fmt(m.I0_A)+' A')+svgText(null,330,95,'I₁ '+fmt(m.I1_A)+' A')+svgText(null,525,95,'I₂ '+fmt(m.I2_A)+' A')+svgText(null,340,397,'I₃ '+fmt(m.I3_A)+' A');
      svg+=svgText('ch50-potential-high',175,227,'high '+fmt(m.phi_high_V)+' V')+svgText('ch50-potential-mid',355,227,'mid '+fmt(m.phi_mid_V)+' V')+svgText('ch50-potential-low',530,227,'low '+fmt(m.phi_low_V)+' V');
      svg+='<path id="ch50-potential-step" d="M180 282 H300 V'+(330-m.phi_mid_V*4)+' H430 V330 H560" fill="none" stroke="#2f6fd0" stroke-width="3"/>';
      svg+=svgText(null,180,350,'离散节点电位示意，纵向4 px/V；不是时间图',14);
    }else{
      svg+=svgLine('ch50-wire-upper',80,110,600,110)+svgLine('ch50-wire-return',600,385,80,385)+svgLine(null,80,110,80,230)+svgLine(null,80,260,80,385);
      svg+=svgLine('ch50-source-positive',60,230,100,230)+svgLine('ch50-source-negative',68,260,92,260)+svgText(null,30,221,'+')+svgText(null,30,282,'−')+svgText(null,105,253,'12 V');
      svg+=svgLine(null,285,110,285,235)+svgRect('ch50-r1-body',273,235,24,70)+svgLine(null,285,305,285,385)+svgText(null,190,280,'R₁ 6 Ω');
      if(m.R2_state==='open')svg+=svgLine('ch50-r2-open-top',515,110,515,230)+svgLine('ch50-r2-open-bottom',515,285,515,385)+'<circle cx="515" cy="230" r="5" fill="white" stroke="#303a37"/><circle cx="515" cy="285" r="5" fill="white" stroke="#303a37"/>'+svgText(null,540,265,'open');
      else svg+=svgLine(null,515,110,515,235)+svgRect('ch50-r2-body',503,235,24,70)+svgLine(null,515,305,515,385)+svgText(null,540,280,'R₂ '+fmt(m.R2_ohm)+' Ω');
      svg+=svgNode('ch50-node-high',80,110)+svgNode('ch50-node-mid',515,110)+svgNode('ch50-node-low',80,385)+svgNode('ch50-node-r1-top',285,110)+svgNode('ch50-node-r1-bottom',285,385)+svgNode('ch50-node-r2-top',515,110)+svgNode('ch50-node-r2-bottom',515,385);
      svg+=currentArrow('ch50-current-I0',110,110,m.I0_A,1,0)+currentArrow('ch50-current-I1',285,145,m.I1_A,0,1)+currentArrow('ch50-current-I2',515,145,m.I2_A,0,1)+currentArrow('ch50-current-I3',240,385,m.I3_A,-1,0);
      svg+=svgText(null,105,80,'I₀ '+fmt(m.I0_A)+' A')+svgText(null,305,175,'I₁ '+fmt(m.I1_A)+' A')+svgText(null,540,175,'I₂ '+fmt(m.I2_A)+' A')+svgText(null,110,422,'I₃ '+fmt(m.I3_A)+' A');
      svg+=svgText('ch50-potential-high',315,327,'high '+fmt(m.phi_high_V)+' V')+svgText('ch50-potential-mid',315,349,'mid '+fmt(m.phi_mid_V)+' V（上轨）')+svgText('ch50-potential-low',315,371,'low '+fmt(m.phi_low_V)+' V（下轨）');
    }
    svg+=svgText(null,700,40,'电压 / V · 同一20 px/V刻度')+svgLine(null,740,64,980,64,'#aab2ae',1);
    for(let i=0;i<=12;i+=3)svg+=svgLine(null,740+i*20,60,740+i*20,68,'#aab2ae',1)+svgText(null,735+i*20,85,String(i),12);
    svg+=svgRect('ch50-voltage-U1',740,105,m.U1_V*20,18,'#9cb9e1')+svgText(null,1000,120,'U₁ '+fmt(m.U1_V)+' V');
    const ux=a?740+m.U1_V*20:740,uy=a?105:145;
    svg+=svgRect('ch50-voltage-U2',ux,uy,m.U2_V*20,18,'#9bceb5')+svgText(null,1000,160,'U₂ '+fmt(m.U2_V)+' V');
    svg+=svgText(null,700,205,'功率 / W · 同一2 px/W刻度');
    [['P1',m.P1_W],['P2',m.P2_W],['Psource',m.Psource_W]].forEach(function(row,i){svg+=svgRect('ch50-power-'+row[0],740,225+i*33,row[1]*2,16,'#e6b47c')+svgText(null,915,240+i*33,row[0]+' '+fmt(row[1])+' W',15);});
    svg+=svgText(null,700,345,'能量转化率，不是电流消耗。',15);
    svg+=svgText(null,700,370,'以下20字段绑定同一模型；null不等于0/∞。',14);
    fields.forEach(function(k,i){svg+=svgText('ch50-label-'+k,700,397+i*17,k,13)+svgText('ch50-value-'+k,905,397+i*17,m[k]===null?'null':fmt(m[k]),13);});
    const x0=100,y0=705,w=475,h=180,xmax=a?3:.35,ymax=a?12:7;
    svg+=svgText(null,60,480,a?'完整试次散点：U₁(I₁)':'完整试次散点：I₀(G₂)',20);
    svg+=svgLine('ch50-plot-x-axis',x0,y0,x0+w,y0,'#303a37',2)+svgLine('ch50-plot-y-axis',x0,y0,x0,y0-h,'#303a37',2);
    for(let i=0;i<= (a?3:7);i++){const value=a?i:i*.05,xx=x0+value/xmax*w;svg+=svgLine(null,xx,y0,xx,y0+5,'#303a37',1)+svgText(null,xx-10,y0+23,fmt(value),13);}
    for(let i=0;i<=(a?3:7);i++){const value=a?i*4:i,yy=y0-value/ymax*h;svg+=svgLine(null,x0-5,yy,x0,yy,'#303a37',1)+svgText(null,x0-30,yy+5,fmt(value),13);}
    svg+=svgText(null,610,740,a?'I₁ / A':'G₂ / S',14)+svgText(null,45,515,a?'U₁ / V':'I₀ / A',14);
    complete(m.mode).forEach(function(t){const x=a?t.model.I1_A:t.model.G2_S,y=a?t.model.U1_V:t.model.I0_A;svg+='<circle id="ch50-point-'+t.record_id+'" cx="'+(x0+x/xmax*w)+'" cy="'+(y0-y/ymax*h)+'" r="5" fill="#2f6fd0" fill-opacity=".45" stroke="#2f6fd0"><title>'+esc(t.record_id+'; '+x+', '+y)+'</title></circle>';});
    el('ch50-geometry').innerHTML=svg;
  }
  function renderSource(){
    const cases=root.Ch50Lab.sourceCases();
    el('ch50-supplement').innerHTML='<details id="ch50-source-cases"><summary>独立反例：固定E=12 V、r=1 Ω，不固定端电压U</summary><p>此三例只读，与主固定U试次隔离；不进入主CSV或主拟合。</p><div class="ch50-scroll"><svg id="ch50-source-geometry" viewBox="0 0 1050 350" class="ch50-special-svg" role="img" aria-label="带内阻电源与并联负载">'+sourceDiagram()+'</svg><table><thead><tr>'+Object.keys(cases[0]).map(function(k){return '<th>'+k+'</th>';}).join('')+'</tr></thead><tbody>'+cases.map(function(c){return '<tr>'+Object.keys(c).map(function(k){return '<td>'+esc(fmt(c[k]))+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div><button id="ch50-source-csv">独立13列反例 CSV</button></details>';
    bind('ch50-source-csv',function(){download('ch50-source-cases.csv',root.Ch50Lab.sourceCSV(),'text/csv;charset=utf-8');});
  }
  function sourceDiagram(){
    return root.Ch50Lab.sourceCases().map(function(c,i){
      const prefix='ch50-src-'+c.case_id,offset=i*350;
      let g='<g transform="translate('+offset+' 0)">'+svgText(null,20,25,c.case_id+' · R₂='+(c.R2_state==='open'?'open':fmt(c.R2_ohm)+' Ω'),17);
      g+=svgLine(prefix+'-wire-top',35,65,100,65)+svgRect(prefix+'-r',100,55,55,20)+svgLine(null,155,65,290,65)+svgLine(null,290,280,35,280)+svgLine(null,35,65,35,145)+svgLine(null,35,175,35,280)+svgLine(null,20,145,50,145)+svgLine(null,25,175,45,175)+svgText(null,55,170,'E='+fmt(c.E_V)+' V',14)+svgText(null,95,48,'r='+fmt(c.r_ohm)+' Ω',14);
      g+=svgLine(null,180,65,180,130)+svgRect(prefix+'-r1',170,130,20,65)+svgLine(null,180,195,180,280)+svgText(null,140,235,'R₁='+fmt(c.R1_ohm)+' Ω',14);
      if(c.R2_state==='open')g+=svgLine(prefix+'-open-top',290,65,290,140)+svgLine(prefix+'-open-bottom',290,190,290,280)+svgText(null,233,175,'open',14);
      else g+=svgLine(null,290,65,290,130)+svgRect(prefix+'-r2',280,130,20,65)+svgLine(null,290,195,290,280)+svgText(null,225,235,'R₂='+fmt(c.R2_ohm)+' Ω',14);
      g+=svgNode(prefix+'-node1',180,65)+svgNode(prefix+'-node2',290,65)+svgNode(prefix+'-node3',180,280)+svgNode(prefix+'-node4',290,280)+svgText(null,35,325,'U='+fmt(c.U_V)+' V',15)+'</g>';
      return g;
    }).join('');
  }
  function meterDiagrams(){
    const v=root.Ch50Lab.meter('voltmeter'),a=root.Ch50Lab.meter('ammeter');
    let left='<svg id="ch50-meter-voltmeter" class="ch50-special-svg" viewBox="0 0 1100 460" role="img" aria-label="3V电压表的表头与串联分压电阻"><rect id="ch50-vm-case" x="100" y="70" width="900" height="260" rx="16" fill="none" stroke="#1f8a5f" stroke-dasharray="10 6"/>';
    left+=svgText(null,45,40,'电压表改装 · 虚线为成表范围',24)+svgLine('ch50-vm-wire-in',45,200,240,200)+'<circle id="ch50-vm-g" cx="280" cy="200" r="40" fill="white" stroke="#303a37" stroke-width="3"/>'+svgText(null,266,210,'G',24)+svgLine('ch50-vm-wire-middle',320,200,620,200)+svgRect('ch50-vm-rs',620,186,150,28)+svgLine('ch50-vm-wire-out',770,200,1060,200)+svgNode('ch50-vm-terminal-plus',45,200)+svgNode('ch50-vm-terminal-minus',1060,200)+svgText(null,140,125,'Rg='+fmt(v.Rg_ohm)+' Ω；Ig='+fmt(v.Ig_A)+' A')+svgText(null,605,125,'Rs='+fmt(v.series_R_ohm)+' Ω')+svgText(null,160,280,'Ug='+fmt(v.Ug_V)+' V')+svgText(null,590,280,'URs='+fmt(v.series_U_V)+' V')+svgText(null,300,365,'外端量程 '+fmt(v.range_V)+' V；成表RV='+fmt(v.total_R_ohm)+' Ω')+svgText(null,100,410,'同一串联路径流Ig；示意箭只表示连接方向，不使用主图20px/A。',18)+svgLine('ch50-vm-arrow',400,175,500,175,'#d1741a',3)+'<path d="M500 175l-10 -5v10z" fill="#d1741a"/></svg>';
    let right='<svg id="ch50-meter-ammeter" class="ch50-special-svg" viewBox="0 0 1100 550" role="img" aria-label="0.6A电流表表头与并联分流电阻"><rect id="ch50-am-case" x="180" y="60" width="720" height="355" rx="16" fill="none" stroke="#1f8a5f" stroke-dasharray="10 6"/>';
    right+=svgText(null,45,32,'电流表改装 · 两条支路跨相同两节点',24)+svgLine('ch50-am-wire-in',40,240,250,240)+svgLine('ch50-am-rail-left',250,140,250,340)+svgLine('ch50-am-rail-right',830,140,830,340)+svgLine(null,250,140,485,140)+'<circle id="ch50-am-g" cx="520" cy="140" r="35" fill="white" stroke="#303a37" stroke-width="3"/>'+svgText(null,510,150,'G',24)+svgLine(null,555,140,830,140)+svgLine(null,250,340,480,340)+svgRect('ch50-am-rsh',480,327,130,26)+svgLine(null,610,340,830,340)+svgLine('ch50-am-wire-out',830,240,1060,240)+svgNode('ch50-am-node-left',250,240)+svgNode('ch50-am-node-right',830,240)+svgText(null,40,220,'It='+fmt(a.range_A)+' A')+svgText(null,330,95,'Rg='+fmt(a.Rg_ohm)+' Ω；Ig='+fmt(a.Ig_A)+' A')+svgText(null,360,300,'Ish='+fmt(a.shunt_I_A)+' A')+svgText(null,330,385,'Rsh=30/599 Ω ≈ '+fmt(a.shunt_R_ohm)+' Ω')+svgText(null,300,450,'共同Ug='+fmt(a.Ug_V)+' V；成表RA='+fmt(a.total_R_ohm)+' Ω')+svgText(null,120,495,'Ug/It 是成表内阻；Rsh 不等于RA。内部箭为连接示意，不用主图同比例。',17)+svgLine('ch50-am-arrow-g',330,140,410,140,'#d1741a',3)+svgLine('ch50-am-arrow-sh',330,340,410,340,'#d1741a',3)+'<path d="M410 140l-10 -5v10zM410 340l-10 -5v10z" fill="#d1741a"/></svg>';
    return '<p>独立改装例；前面主观察仍使用理想表，不将这些内阻偷偷加入主模型。</p><div class="ch50-scroll">'+left+right+'</div><div class="ch50-conclusion"><p>电压表：Rs=3/Ig−Rg=2970 Ω，RV=Rg+Rs=3000 Ω。电流表：Rsh=Ug/(It−Ig)=30/599 Ω，Ish=.599 A；RA=Ug/It=.050 Ω。教材约5.0×10⁻² Ω是Rsh的两位有效数近似，不是精确RA。</p></div>';
  }
  function boundaries(){
    return '<section class="ch50-card"><h3>独立边界条件卡（不进主记录/拟合）</h3><label>原条件<select id="ch50-boundary-select"><option value="series-open">A之外：R₂断路</option><option value="parallel-short">B之外：理想源直接并联0 Ω短线</option></select></label><p>先写所选原状态适用条件，再揭示解释；这里只读理论，不做实物短路。</p><label>适用条件<input id="ch50-boundary-condition" type="text"></label><button id="ch50-boundary-confirm">保存条件并揭示</button><div id="ch50-boundary-reveal" hidden></div></section>';
  }
  function bindBoundary(){
    bind('ch50-boundary-confirm',function(){const reason=el('ch50-boundary-condition').value;if(!reason.trim())return notice('请先写有效条件。');const kind=el('ch50-boundary-select').value,b=root.Ch50Lab.boundary(kind);if(!state.teacher)event('boundary-condition',{kind:kind,text:reason});
      let drawing=svgLine(null,100,85,250,85)+svgLine(null,340,85,620,85)+svgLine(null,620,330,100,330)+svgLine(null,100,85,100,185)+svgLine(null,100,215,100,330)+svgLine(null,80,185,120,185)+svgLine(null,88,215,112,215)+svgText(null,140,205,'理想源要求 '+fmt(b.source_command_V)+' V');
      if(kind==='series-open')drawing+=svgRect('ch50-boundary-r1',250,73,90,24)+svgLine(null,620,85,620,180)+svgLine(null,620,240,620,330)+'<circle cx="620" cy="180" r="5" fill="white" stroke="#303a37"/><circle cx="620" cy="240" r="5" fill="white" stroke="#303a37"/>'+svgText(null,680,195,'真实断口')+svgText(null,680,230,'U₂='+fmt(b.U2_V)+' V')+svgText(null,250,280,'I=0 A；U₁=0 V；Req无有限值');
      else drawing+=svgLine(null,250,85,340,85)+svgLine('ch50-boundary-short',620,85,620,330,'#c8402f',5)+svgText(null,650,185,'理想短线要求 '+fmt(b.short_required_V)+' V')+svgText(null,250,280,'无有限一致解；所有电流/功率/电势为null');
      const node=el('ch50-boundary-reveal');node.hidden=false;node.innerHTML='<div class="ch50-scroll"><svg id="ch50-boundary-geometry" class="ch50-special-svg" viewBox="0 0 1100 400" role="img" aria-label="独立边界拓扑">'+drawing+'</svg></div><p>'+esc(b.reason)+'；validity='+esc(b.validity)+'。'+(kind==='series-open'?'所有I=0 A，P₁=P₂=P源=0 W；U₁=0 V、U₂=12 V、Req无有限值。断路不推出两端零电压；不是主A的局部旁路。':'12 V与0 V要求冲突，不计算巨大有限电流、不补源内阻或钳流。')+'</p>';});
    const selector=el('ch50-boundary-select');if(selector)selector.addEventListener('change',function(){el('ch50-boundary-reveal').hidden=true;el('ch50-boundary-condition').value='';});
  }
  function media(id){
    ensure();if(activeMode){cancel('left-beat');pause('left-beat');activeMode=null;}
    document.body.classList.toggle('ch50-quiz', ['q1','q2','final1'].includes(id));
    const spec=lesson.narration_all[id], beat=lesson.interaction_sequence.find(function(b){return b.id===id;});
    let content='<section class="ch50-card"><div class="ch50-kicker">'+esc(id)+'</div><h2>'+esc(beat.title)+'</h2>';
    if(['series','parallel'].includes(id))return;
    if(id==='application')content+=meterDiagrams();
    else if(id==='intro')content+='<p class="ch50-media-copy">电流经过电阻，会被逐段消耗吗？<br>接入另一条支路，必然抢走原支路电流吗？</p><p>先预测与观察，再引用自己的记录解释。两段屏幕探究约15—20分钟，另有两段各10分钟纸笔。</p>';
    else if(id==='q1'||id==='q2'||id==='final1')content+='<p class="ch50-note">题外条件条：恒温欧姆电阻、理想导线、稳态；p3按单路径稳态讨论，p4两支路跨同节点，p5限定两个有限正电阻并联。open与理想源短路不在p5条件内。原7题对象完整保留。</p>';
    else if(id==='finish'){finish();return;}
    else if(id==='methodcard')content+='<div class="ch50-conclusion">'+lesson.workedExample.map(function(row){return '<p class="ch50-media-copy">'+esc(row)+'</p>';}).join('')+'</div>';
    else content+='<div class="ch50-conclusion"><p class="ch50-media-copy">'+esc(spec.replace(/\[\[\w+\]\]/g,''))+'</p></div>';
    if(id==='compare')content+='<div class="ch50-conclusion"><p>A：I₀=I₁=I₂=I₃；U=U₁+U₂；U/I=R₁+R₂。B：I₀=I₁+I₂；U₁=U₂=U；I₀/U=1/R₁+G₂。</p><p>回到原ID、单位与节点验证，不把不同试次的电流变化解释为沿路径的消耗。</p></div>';
    content+='</section>';if(id==='methodcard'||id==='review')content+=boundaries();
    el('ch50-content').innerHTML=content;bindBoundary();applyConclusionVisibility();distribution();
  }
  function run(id){
    panel(0);const generation=P.gen;
    queueMicrotask(function(){if(P.gen===generation&&lesson.interaction_sequence[P.i].id===id&&!['series','parallel'].includes(id))media(id);});
  }
  function finish(){
    ensure();activeMode=null;cancel('finish');pause('finish');document.body.classList.remove('ch50-quiz');
    const count=['series','parallel'].reduce(function(n,mode){return n+gates(mode).filter(Boolean).length;},0);
    el('ch50-content').innerHTML='<section id="ch50-finish" class="ch50-card"><div class="ch50-kicker">保存证据 / 不授分</div><h2>屏幕探究留痕</h2><p id="ch50-finish-gates">过程门槛 '+count+' / 14；完整主试次 '+state.trials.filter(function(t){return t.complete;}).length+' / 12。</p><p>causalVerified=false；completionVerified=false。数值匹配、非空解释与领取均不认证理解或完成，教师仍需核验两份重构和两张纸笔。</p><p>请用下方按钮保存主CSV及全部JSON；最新总结只进JSON，首次理由和错误尝试不覆盖。</p></section>';
    distribution(); // No engine done/finishCard call: never register chapter completion.
  }
  function init(spec){lesson=spec;ensure();setTimeout(tick,100);}
  root.Ch50UI=Object.freeze({init:init,run:run,media:media,core:core,finish:finish,guardStep:guardStep,snapshot:snapshot});
})(window);
