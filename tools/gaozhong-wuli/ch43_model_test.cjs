'use strict';
// Optional finite model check. Authored for handoff; implementation worker does not execute it.
// Run only after the coordinator authorizes a product suite: node .../ch43_model_test.cjs --authorized
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
function runAuthorized() {
  const source = fs.readFileSync(path.resolve(__dirname, '../../site/gaozhong-wuli/lib/ch43-lab.js'), 'utf8');
  const end = '// CH43_KERNEL_END\n';
  const kernel = source.slice(0, source.indexOf(end) + end.length);
  assert.equal(Buffer.byteLength(kernel), 7478);
  assert.equal(crypto.createHash('sha256').update(kernel).digest('hex'), 'f00b6076fc0420fb3ed9c12d05a1003ae73dd76ef84f7a8f6ebce9a68e77d9cf');
  const sandbox = { module: { exports: {} } };
  vm.runInNewContext(kernel, sandbox);
  const k = sandbox.module.exports;
  const expected = { model: 2, settings: 1, sample: 2, samples: 1, toCSV: 2 };
  Object.entries(expected).forEach(([name, arity]) => assert.equal(k[name].length, arity));
  const approx = (actual, value) => assert.ok(Math.abs(actual - value) <= Math.max(1e-14, 1e-12 * Math.abs(value)));
  let count = 0;
  for (let i = -8; i <= 8; i++) {
    const c = i * 25, m = k.model('reference', c), rows = k.samples(m);
    assert.equal(rows.length, 1); assert.equal(rows[0].u, null); assert.equal(rows[0].x_m, null);
    approx(m.phiA_V, 100 + c); approx(m.phiB_V, 50 + c); approx(m.U_AB_V, 50); approx(m.W_AB_J, -1e-7);
    const theta = i * 45 / 4, b = k.model('equipotential', theta), br = k.samples(b);
    assert.equal(br.length, 81);
    const cos = Math.abs(theta) === 90 ? 0 : theta === 0 ? 1 : Math.cos(theta * Math.PI / 180);
    const sin = theta === 90 ? 1 : theta === -90 ? -1 : theta === 0 ? 0 : Math.sin(theta * Math.PI / 180);
    br.forEach((p, j) => {
      const u = j / 80; assert.equal(p.u, u); approx(p.x_m, .5 * cos * u); approx(p.y_m, .5 * sin * u); approx(p.W_A_to_u_J, 1e-7 * cos * u); assert.equal(p.t_s, null); assert.equal(p.K_J, null);
      if (Math.abs(theta) === 90) { assert.equal(p.W_A_to_u_J, 0); assert.equal(p.Ex_N_per_C, 100); assert.equal(p.Fx_N, 2e-7); }
    });
    count += rows.length + br.length;
  }
  assert.equal(count, 1394);
  assert.equal(k.columns.length, 51);
  const trials = [-200, -100, -50, 0, 200, 0].map((v, i) => ({ id: 'A' + i, mode: 'reference', parameter_value: v, complete: true }));
  [-90, -45, 0, 45, 90, 45].forEach((v, i) => trials.push({ id: 'B' + i, mode: 'equipotential', parameter_value: v, complete: true }));
  const csv = k.toCSV(trials, 'original summary');
  assert.ok(csv.startsWith('\uFEFF')); assert.equal(csv.split('\r\n').length - 2, 492);
  assert.throws(() => k.model('reference', 1)); assert.throws(() => k.settings('reference', 0));
  assert.throws(() => k.sample(k.model('reference', 0), 0)); assert.throws(() => k.toCSV([], {}));
  return { samples: count, mainRows: 492, csvColumns: 51 };
}
module.exports = { runAuthorized };
if (require.main === module) {
  if (process.argv[2] !== '--authorized') throw new Error('Coordinator authorization required for a product suite');
  process.stdout.write(JSON.stringify(runAuthorized()) + '\n');
}
