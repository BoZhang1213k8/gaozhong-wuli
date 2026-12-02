/* 本书共用元件（lib/wuli.js）。一节课一页，页页都从这一份拿：
   配色含义、矢量箭头、文字、一维坐标轴、二维图像框、小车、树、地面。
   加一个元件只在确实有两节课以上要重画时才加进来。 */
'use strict';

/* ---------- 颜色：全系列含义固定 ---------- */
const INK = COL.chalk;
const BLUE = '#2f6fd0';    // 位置、坐标
const ORAN = '#d1741a';    // 速度、变化率
const RED = '#c8402f';     // 加速度、合力、结论
const GRN = '#1f8a5f';     // 强调、易错
const BOARD = '#fbfaf5';
const HELPER = '#5b7fa6';

/* 完成卡：本书的“章”其实是“节”，把「第 N 章完成」改成「第 N 节」 */
try {
  TRANSLATIONS.zh.chapterComplete = '{n}';
  TRANSLATIONS.zh.chapterNumber = '{n}';
  TRANSLATIONS.zh.nextChapter = '下一节';
  TRANSLATIONS.zh.quickChecks = '本课小测';
  TRANSLATIONS.zh.chapterPractice = '课后练习';
} catch (e) { /* 别的语言不用管 */ }

/* ---------- 基本图元 ---------- */
const line = (p, d, w, color, extra = {}) => path(p, d, { stroke: color, 'stroke-width': w, ...extra });
const clamp01 = v => Math.max(0, Math.min(1, v));

function arw(p, x1, y1, x2, y2, color, w = 4, o = {}) {
  const g = G(p, o);
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 3) return g;
  const a = Math.atan2(dy, dx), hl = Math.min(18, L * .5);
  line(g, `M${x1} ${y1}L${x2 - Math.cos(a) * hl * .8} ${y2 - Math.sin(a) * hl * .8}`, w, color);
  path(g, `M${x2} ${y2}L${x2 - Math.cos(a - .36) * hl} ${y2 - Math.sin(a - .36) * hl}L${x2 - Math.cos(a + .36) * hl} ${y2 - Math.sin(a + .36) * hl}Z`,
    { fill: color, stroke: color, 'stroke-width': 2 });
  return g;
}
/* 逐帧改长度用的箭头：先建两支空 path，再在 prog 里 setArw */
function setArw(shaft, head, x1, y1, x2, y2, min = 6) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < min) { shaft.setAttribute('d', ''); head.setAttribute('d', ''); return; }
  const a = Math.atan2(dy, dx), hl = Math.min(18, L * .5);
  shaft.setAttribute('d', `M${x1} ${y1}L${x2 - Math.cos(a) * hl * .8} ${y2 - Math.sin(a) * hl * .8}`);
  head.setAttribute('d', `M${x2} ${y2}L${x2 - Math.cos(a - .36) * hl} ${y2 - Math.sin(a - .36) * hl}L${x2 - Math.cos(a + .36) * hl} ${y2 - Math.sin(a + .36) * hl}Z`);
}

const txt = (p, str, x, y, t0, { size = 30, fill = INK, anchor = 'start', weight = 500, font, halo = true } = {}) => {
  const e = T(p, str, { x, y, size, fill, anchor, weight, font, o: t0 === undefined ? 1 : 0 });
  if (halo) {
    e.setAttribute('paint-order', 'stroke');
    e.setAttribute('stroke', BOARD);
    e.setAttribute('stroke-width', 6);
    e.setAttribute('stroke-linejoin', 'round');
  }
  if (t0 !== undefined) show(e, t0);
  return e;
};
const fml = (p, str, x, y, t0, { size = 42, fill = INK, anchor = 'start' } = {}) =>
  txt(p, str, x, y, t0, { size, fill, anchor, font: MATH });

/* ---------- 场景元件 ---------- */
/* 小车：车身 + 车厢 + 两个轮子，横向 −64…64 */
function carShape(p, body = '#e6e0cf', edge = INK) {
  const g = G(p);
  mk('path', { d: 'M-64 2 L-32 2 L-20 -26 L26 -26 L42 2 L64 2 L64 18 Q64 24 58 24 L-58 24 Q-64 24 -64 18 Z', fill: body, stroke: edge, 'stroke-width': 3, 'stroke-linejoin': 'round' }, g);
  mk('path', { d: 'M-26 -20 L-16 -1 L14 -1 L6 -20 Z', fill: '#ffffff', stroke: edge, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, g);
  [[-36, 24], [36, 24]].forEach(([cx, cy]) => mk('circle', { cx, cy, r: 11, fill: '#ffffff', stroke: edge, 'stroke-width': 3 }, g));
  return g;
}
/* 树：基点 (x, y) 在地面线上 */
function tree(p, x, y, s = 1, color = INK) {
  const g = G(p, { x, y, s });
  line(g, 'M0 0V-64', 7, '#8a7150');
  mk('ellipse', { cx: 0, cy: -92, rx: 40, ry: 44, fill: '#9fc0a0', stroke: color, 'stroke-width': 2.5 }, g);
  mk('ellipse', { cx: -26, cy: -74, rx: 26, ry: 27, fill: '#aecbb0', stroke: color, 'stroke-width': 2 }, g);
  mk('ellipse', { cx: 26, cy: -76, rx: 24, ry: 25, fill: '#aecbb0', stroke: color, 'stroke-width': 2 }, g);
  return g;
}
/* 地面线 + 阴影 */
function ground(p, y, x1 = 96, x2 = 1230) {
  line(p, `M${x1} ${y}H${x2}`, 3.5, COL.dim);
  for (let x = x1 + 16; x < x2; x += 30) line(p, `M${x} ${y + 1}l-15 17`, 2.5, COL.faint);
}
/* 说明栏虚线 */
const rule = p => line(p, 'M1258 96V812', 2, COL.faint, { 'stroke-dasharray': '4 10' });

/* ---------- 坐标与图像 ---------- */
/* 一维坐标轴：X 把物理量映射到像素，返回 {X, y, axis} */
function axis1D(p, { x0, y, xEnd, X, vmax, step = 1, label, unit = '', size = 21 }) {
  arw(p, x0 - 46, y, xEnd + 44, y, COL.dim, 3);
  for (let v = 0; v <= vmax; v += step) {
    line(p, `M${X(v)} ${y - 7}V${y + 7}`, 2.5, COL.faint);
    txt(p, String(v), X(v), y + 34, .3, { size, fill: COL.dim, anchor: 'middle', font: MATH });
  }
  txt(p, `${label} /${unit}`, xEnd + 52, y + 34, .3, { size: size + 1, fill: COL.dim, font: MATH });
}
/* 二维图像框：px(t) / py(v) 由各页给出；xmax、ymax 决定刻度 */
function frame(p, { px, py, xmax, ymax, xs = 1, ys = 5, xunit = 's', yunit = '', xlabel = 't', ylabel = 'x', size = 22 }) {
  arw(p, px(0) - 40, py(0), px(xmax * 1.06) + 26, py(0), COL.dim, 3);
  arw(p, px(0), py(0) + 22, px(0), py(ymax) - 34, COL.dim, 3);
  for (let t = xs; t <= xmax; t += xs) {
    line(p, `M${px(t)} ${py(0) - 7}V${py(0) + 7}`, 2.5, COL.faint);
    txt(p, String(t), px(t), py(0) + 34, .2, { size, fill: COL.dim, anchor: 'middle', font: MATH });
  }
  for (let v = ys; v <= ymax; v += ys) {
    line(p, `M${px(0) - 7} ${py(v)}H${px(0) + 7}`, 2.5, COL.faint);
    txt(p, String(v), px(0) - 14, py(v) + 8, .2, { size, fill: COL.dim, anchor: 'end', font: MATH });
  }
  txt(p, `${xlabel} /${xunit}`, px(xmax) + 34, py(0) + 36, .2, { size, fill: COL.dim, font: MATH });
  txt(p, `${ylabel} /${yunit}`, px(0) - 16, py(ymax) - 40, .2, { size, fill: COL.dim, anchor: 'end', font: MATH });
  txt(p, 'O', px(0) - 22, py(0) + 34, .2, { size: size + 2, fill: COL.dim, anchor: 'middle', font: MATH });
}
/* 曲线：d 由参数函数生成 */
function curvePath(px, py, f, t0, t1, n = 80) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * i / n;
    d += (i ? 'L' : 'M') + px(t).toFixed(1) + ' ' + py(f(t)).toFixed(1);
  }
  return d;
}
/* 带光晕的小圆点（图像上的关键点） */
function spot(p, x, y, r = 9, fill = RED) {
  const g = G(p, { x, y, s: 0, o: 0 });
  mk('circle', { cx: 0, cy: 0, r, fill, stroke: INK, 'stroke-width': 2 }, g);
  return g;
}
/* 打点/爆炸记号 */
function burst(p, x, y, color = RED, t0) {
  const g = G(p, { x, y, o: 0, s: .5 });
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * i / 6 + .2;
    line(g, `M${10 * Math.cos(a)} ${10 * Math.sin(a)}L${22 * Math.cos(a)} ${22 * Math.sin(a)}`, 3.5, color);
  }
  if (t0 !== undefined) { tw(g, { o: 1 }, t0, .15); tw(g, { s: 1 }, t0, .3, out); }
  return g;
}
