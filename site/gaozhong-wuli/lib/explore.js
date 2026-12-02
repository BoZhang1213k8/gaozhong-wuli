/* Shared interaction shell. A chapter supplies the physics model through update(), readout() and rows().
   The shell never auto-corrects a student's model: it reveals the outcome after the prediction and lets the
   control produce the physical result. */
'use strict';
const EXPLORE = (() => {
  const download = (headers, rows, filename) => {
    const text = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.style.display = 'none';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const printTasks = (title, fixed, tasks) => {
    const w = window.open('', '_blank', 'width=760,height=900');
    if (!w) return;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    w.document.write(`<title>${esc(title)}</title><style>body{font:18px/1.7 system-ui;padding:28px;color:#111}h1{font-size:28px}li{margin:14px 0}.line{height:34px;border-bottom:1px solid #999;margin:8px 0 18px}</style><h1>${esc(title)}</h1><p>${esc(fixed)}</p><ol>${tasks.map(t => `<li>${esc(t)}<div class="line"></div></li>`).join('')}</ol>`);
    w.document.close();
    setTimeout(() => w.print(), 200);
  };

  function mount(cfg) {
    let answered = false;
    const c = card(cfg.pos || { x: 880, y: 70, w: 650, maxH: 760, cls: 'side' }, 'explore-card');
    const kick = h('p', 'ex-kicker');
    kick.textContent = cfg.kicker || '预测锁 · 先押判断';
    const q = h('p', 'ex-q');
    q.textContent = cfg.question;
    const fixed = h('p', 'ex-fixed');
    fixed.textContent = cfg.fixed || '';
    const hint = h('p', 'ex-hint');
    hint.textContent = cfg.hint || '先作答，控制才会解锁。';
    const opts = h('div', 'opts');
    const fb = h('div', 'fb');
    fb.setAttribute('aria-live', 'polite');
    const controls = h('div', 'ex-controls');
    controls.hidden = true;
    const row = h('label', 'ex-row');
    const controlLabel = document.createTextNode(cfg.control.label);
    row.append(controlLabel);
    let control;
    if (cfg.control.type === 'select') {
      control = h('select');
      for (const option of cfg.control.options) {
        const el = h('option');
        el.value = option.value;
        el.textContent = option.label;
        control.append(el);
      }
    } else {
      control = h('input');
      Object.assign(control, { type: 'range', min: cfg.control.min, max: cfg.control.max, step: cfg.control.step, value: cfg.control.value });
    }
    control.setAttribute('aria-label', cfg.control.label);
    control.disabled = true;
    row.append(control);
    const unit = h('span');
    unit.textContent = cfg.control.unit || '';
    row.append(unit);
    const readout = h('div', 'ex-readout');
    readout.setAttribute('aria-live', 'polite');
    const state = h('div', 'ex-state');
    const actions = h('div', 'ex-actions');
    const reset = h('button', 'btn quiet');
    reset.type = 'button';
    reset.textContent = '重置';
    reset.disabled = true;
    const csv = h('button', 'btn quiet');
    csv.type = 'button';
    csv.textContent = '导出 CSV';
    csv.disabled = true;
    const print = h('button', 'btn quiet');
    print.type = 'button';
    print.textContent = '打印纸笔任务';
    print.disabled = !cfg.paper;
    const finish = h('button', 'btn go');
    finish.type = 'button';
    finish.textContent = '完成实验';
    finish.disabled = true;
    const check = h('label', 'ex-check');
    const hideAnswer = h('input');
    hideAnswer.type = 'checkbox';
    check.append(hideAnswer, document.createTextNode(' 教师模式：隐藏结论'));
    actions.append(reset, csv, print, finish, check);
    const task = h('details', 'ex-task');
    const summary = h('summary');
    summary.textContent = '纸笔任务（课上写）';
    task.append(summary);
    const taskList = h('ol');
    for (const text of cfg.paper || []) {
      const li = h('li');
      li.textContent = text;
      taskList.append(li);
    }
    task.append(taskList);
    c.append(kick, q, fixed, opts, fb, controls, readout, state, actions, task);
    controls.append(row);

    const ui = { control, readout, state, card: c, apply, setTeacher };
    const buttons = (cfg.options || []).map((text, i) => {
      const b = h('button', 'opt');
      b.type = 'button';
      b.textContent = text;
      b.onclick = () => {
        if (answered) return;
        answered = true;
        buttons.forEach(x => { x.disabled = true; });
        if (i === cfg.right) b.classList.add('good'); else b.classList.add('bad');
        if (i !== cfg.right) buttons[cfg.right].classList.add('good');
        if (!Object.hasOwn(SCORE, cfg.id + '-predict')) SCORE[cfg.id + '-predict'] = { right: i === cfg.right ? 1 : 0, total: 1 };
        fb.className = 'fb ' + (i === cfg.right ? 'ok' : 'no');
        fb.textContent = i === cfg.right ? (cfg.correct || '对。') : (cfg.wrong || '再想：先判断物理条件，再操作。');
        controls.hidden = false;
        control.disabled = false;
        reset.disabled = csv.disabled = finish.disabled = false;
        cfg.reveal?.();
        apply(control.value);
        setTimeout(() => control.focus({ preventScroll: true }), 0);
      };
      opts.append(b);
      return b;
    });

    function apply(raw) {
      const out = cfg.update(raw, ui) || {};
      readout.textContent = out.readout || '';
      state.textContent = out.state || '';
    }
    function setTeacher(hidden) {
      readout.style.visibility = hidden ? 'hidden' : 'visible';
      state.style.visibility = hidden ? 'hidden' : 'visible';
      cfg.hide?.(hidden);
    }
    control.addEventListener(control.tagName === 'SELECT' ? 'change' : 'input', () => apply(control.value));
    reset.onclick = () => { control.value = cfg.control.value; apply(control.value); };
    csv.onclick = () => {
      const data = cfg.data?.() || { headers: [], rows: [], filename: 'data.csv' };
      download(data.headers || [], data.rows || [], data.filename || 'data.csv');
    };
    print.onclick = () => printTasks(cfg.title || '探究任务单', cfg.printFixed || fixed.textContent, cfg.paper || []);
    finish.onclick = () => cfg.done();
    hideAnswer.onchange = () => { state.hidden = hideAnswer.checked; setTeacher(hideAnswer.checked); };
    return ui;
  }

  return { mount, download, printTasks };
})();
