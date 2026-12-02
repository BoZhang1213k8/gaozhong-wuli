/* Prediction, measured trials, written reconstruction and transfer for the remaining lessons.
   A lesson supplies all physics, rendering and CSV; this file owns only the learning sequence. */
'use strict';
const INQUIRY = (() => {
  function create(cfg) {
    let picture;
    const session = { completed: false, value: cfg.control.value };
    const teacher = cfg.teacher || { hidden: false, locked: false, vectors: true };
    function guardStep(i) { const gate = cfg.step || 1; return i > gate && (!session.completed || teacher.hidden) ? gate : i; }
    function stage() { picture = cfg.stage(); }
    function ask(done) {
      session.completed = false;
      const c = card({ x: 870, y: 65, w: 660, maxH: 770, cls: 'side' }, 'explore-card inquiry-card');
      c.addEventListener('keydown', e => { if (e.target.matches('textarea, select')) e.stopPropagation(); });
      c.innerHTML = `<p class="ex-kicker">预测 → 实验 → 证据 → 重构 → 迁移</p>
        <p class="ex-fixed"></p><p class="ex-q"></p>
        <fieldset class="iq-prediction"><legend>先用30秒写下判断与理由</legend><div class="iq-options"></div><textarea aria-label="预测理由" rows="2" placeholder="我预测……因为……"></textarea><button type="button" class="btn quiet" data-action="predict">提交预测，开始实验</button></fieldset>
        <p data-role="feedback" aria-live="polite"></p>
        <div class="ex-controls" hidden><label class="iq-field"><span data-role="parameter-label"></span><input type="range" aria-label="实验参数" disabled><output></output></label>
        <div class="ex-actions"><button type="button" class="btn go" data-action="run">释放并计时</button><button type="button" class="btn quiet" data-action="reset">回到初态</button></div>
        <label class="iq-field">回看时间 t / s<input type="range" min="0" step="0.001" value="0" aria-label="回看时间" disabled></label><div class="ex-readout" aria-live="polite"></div><p class="ex-hint" data-role="trial-hint"></p>
        <table class="iq-table"><thead><tr></tr></thead><tbody></tbody></table></div>
        <fieldset data-role="rebuild" hidden><legend>先写自己的证据和解释</legend><label><span data-role="evidence-question"></span><textarea aria-label="实验证据" rows="2"></textarea></label><label><span data-role="reason-question"></span><textarea aria-label="重构理由" rows="2"></textarea></label><button type="button" class="btn quiet" data-action="rebuild">提交重构并核对</button></fieldset>
        <section class="iq-answer" hidden><p data-role="explanation"></p><label><input type="checkbox" data-action="equations">显示方程与判据</label><p data-role="equations" hidden></p><p data-role="transfer-question"></p><div data-role="transfer-inputs"></div><button type="button" class="btn quiet" data-action="transfer">检查迁移结果</button><p data-role="transfer-feedback" aria-live="polite"></p></section>
        <div class="ex-actions"><button type="button" class="btn quiet" data-action="csv" disabled>导出原始 CSV</button><button type="button" class="btn quiet" data-action="paper">打印纸笔任务</button><button type="button" class="btn go" data-action="finish" disabled>完成实验</button></div>
        <details class="ex-task"><summary>教师开关与纸笔任务</summary><label><input type="checkbox" data-action="lock">锁定参数</label><label><input type="checkbox" data-action="hide">隐藏解释与答案（保留在实验）</label><label><input type="checkbox" data-action="vectors">显示矢量</label><p>预测分布可由教师用纸条/举手收集；本页仅保留本机本次实验。文字框记录表达，不自动判定推理正确。</p><ol></ol></details>`;
      const one = q => c.querySelector(q), act = n => one(`[data-action="${n}"]`), role = n => one(`[data-role="${n}"]`);
      const input = one('[aria-label="实验参数"]'), time = one('[aria-label="回看时间"]');
      if (cfg.runLabel) act('run').textContent = cfg.runLabel;
      one('.ex-fixed').textContent = cfg.fixed;
      one('.ex-q').textContent = cfg.question;
      cfg.options.forEach((text, i) => {
        const label = h('label'), radio = h('input');
        Object.assign(radio, { type: 'radio', name: cfg.id + '-prediction', value: String(i) });
        label.append(radio, document.createTextNode(text)); one('.iq-options').append(label);
      });
      if (cfg.tableCaption) one('table').prepend(h('caption', '', cfg.tableCaption));
      cfg.columns.forEach(text => one('thead tr').append(h('th', '', text)));
      role('trial-hint').textContent = cfg.trialHint;
      role('evidence-question').textContent = cfg.questions[0];
      role('reason-question').textContent = cfg.questions[1];
      role('explanation').textContent = cfg.explanation;
      role('equations').textContent = cfg.equations;
      role('transfer-question').textContent = cfg.transfer.question;
      const transferInputs = cfg.transfer.fields.map(field => {
        const label = h('label'), el = h('input');
        Object.assign(el, { type: 'number', step: 'any' }); el.setAttribute('aria-label', field.label);
        label.append(document.createTextNode(field.label + ' '), el); role('transfer-inputs').append(label);
        return el;
      });
      Object.assign(input, { min: cfg.control.min, max: cfg.control.max, step: cfg.control.step, value: session.value });
      role('parameter-label').textContent = `${cfg.control.label} / ${cfg.control.unit}（${input.min}—${input.max}）`;
      act('hide').checked = teacher.hidden; act('lock').checked = teacher.locked; act('vectors').checked = teacher.vectors;
      let committed = false, launched = false, running = false, unlocked = false, transferPassed = false;
      let current = cfg.model(input.value), elapsed = 0, frame = 0, disposed = false;
      const trials = [], measured = [], gen = P.gen, view = picture;
      function transferValid() { return transferInputs.every((el, i) => el.value !== '' && Number.isFinite(+el.value) && Math.abs(+el.value - cfg.transfer.fields[i].answer) <= (cfg.transfer.fields[i].tolerance || .0001)); }
      function paperTasks() { return cfg.predictionPaper && (!unlocked || teacher.hidden) ? cfg.predictionPaper : cfg.paper; }
      function answers() {
        one('.ex-task ol').replaceChildren();
        paperTasks().forEach(text => one('.ex-task ol').append(h('li', '', text)));
        one('.iq-answer').hidden = !unlocked || teacher.hidden;
        act('finish').disabled = !transferPassed || !transferValid() || teacher.hidden;
      }
      function locks() { input.disabled = !committed || running || teacher.locked; act('run').disabled = !committed || running; }
      function paint() {
        view.render(current, elapsed, launched, teacher.vectors);
        one('.ex-readout').textContent = launched ? cfg.readout(current, elapsed) : '初态已准备。释放后再观察结果。';
        time.value = elapsed;
      }
      function stop() { cancelAnimationFrame(frame); running = false; locks(); }
      function initial() {
        stop(); session.value = +input.value; current = cfg.model(input.value); elapsed = 0; launched = false; time.disabled = true;
        one('output').textContent = `${(+input.value).toFixed(cfg.control.digits || 1)} ${cfg.control.unit}`;
        paint();
      }
      function record() {
        measured.push(current);
        if (!trials.some(s => s.value === current.value)) trials.push(current);
        one('tbody').replaceChildren();
        trials.forEach(s => {
          const tr = h('tr'); cfg.result(s).forEach(value => tr.append(h('td', '', String(value)))); one('tbody').append(tr);
        });
        const ready = trials.length >= 2 && (!cfg.ready || cfg.ready(trials));
        role('rebuild').hidden = !ready;
        role('feedback').textContent = ready ? '证据已记录。先回答两条追问，再核对规律。' : cfg.trialHint;
        c.dataset.trials = String(trials.length); act('csv').disabled = false;
      }
      act('predict').onclick = () => {
        const chosen = one('input[type="radio"]:checked'), text = one('[aria-label="预测理由"]').value.trim();
        if (!chosen || text.length < 4) { role('feedback').textContent = '请选择预测，并用至少4个字写出理由。'; return; }
        committed = true; c.dataset.prediction = chosen.value;
        one('.iq-prediction').disabled = true; one('.ex-controls').hidden = false;
        role('feedback').textContent = '预测已记录，暂不判对错。请用实验检验。'; locks();
      };
      act('run').onclick = () => {
        if (!committed || running) return;
        launched = true; running = true; elapsed = 0; time.max = current.end; time.disabled = false; locks();
        const began = performance.now();
        function step(now) {
          if (disposed || P.gen !== gen) return;
          elapsed = Math.min(current.end, (now - began) / 1000 * (cfg.rate || .5)); paint();
          if (elapsed >= current.end) { stop(); record(); } else frame = requestAnimationFrame(step);
        }
        frame = requestAnimationFrame(step);
      };
      input.oninput = initial; time.oninput = () => { stop(); elapsed = +time.value; paint(); };
      act('reset').onclick = initial;
      act('lock').onchange = () => { teacher.locked = act('lock').checked; locks(); };
      act('hide').onchange = () => { teacher.hidden = act('hide').checked; answers(); };
      act('vectors').onchange = () => { teacher.vectors = act('vectors').checked; paint(); };
      act('equations').onchange = () => { role('equations').hidden = !act('equations').checked; };
      act('rebuild').onclick = () => {
        const texts = [one('[aria-label="实验证据"]'), one('[aria-label="重构理由"]')].map(el => el.value.trim());
        if (texts.some(text => text.length < 6)) { role('feedback').textContent = '请用实验数据回答两条追问，每条至少6个字。'; return; }
        unlocked = true; answers(); role('feedback').textContent = '解释已记录，请对照数据核查，再完成新情境迁移。';
      };
      transferInputs.forEach(el => { el.oninput = () => { transferPassed = false; role('transfer-feedback').textContent = '答案已修改，请重新检查。'; answers(); }; });
      act('transfer').onclick = () => {
        transferPassed = transferValid(); role('transfer-feedback').textContent = transferPassed ? '数值一致。请在纸上补全方程、单位与判定依据。' : cfg.transfer.hint; answers();
      };
      act('paper').onclick = () => EXPLORE.printTasks(cfg.title + ' 学生任务单', cfg.fixed, paperTasks());
      act('csv').onclick = () => {
        const data = cfg.csv(measured); EXPLORE.download(data.headers, data.rows, cfg.id + '-raw.csv');
      };
      act('finish').onclick = () => {
        if (!transferPassed || !transferValid() || teacher.hidden) return;
        session.completed = true; done();
      };
      P.keys = e => !c.contains(e.target) && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key);
      P.cleanup.push(() => { disposed = true; cancelAnimationFrame(frame); });
      initial(); answers();
    }
    return { stage, ask, guardStep, isComplete: () => session.completed };
  }
  return { create };
})();
