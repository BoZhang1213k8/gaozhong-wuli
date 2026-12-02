/* Physics assertions independent of the browser and rendering. */
const fs = require('fs');
const vm = require('vm');
const assert = require('node:assert/strict');
const code = fs.readFileSync('site/gaozhong-wuli/lib/ch22-lab.js', 'utf8');
const lab = vm.runInNewContext(code + '\nC22LAB;');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
let states = 0;
for (const [mode, max, step] of [['speed', 4, .5], ['delay', .2, .05], ['vertical', 2, .25]]) {
  for (let value = 0; value <= max + 1e-9; value += step) {
    const s = lab.settings(mode, value);
    const ta = lab.landingTime(s, 'A'), tb = lab.landingTime(s, 'B');
    near(ta, .4);
    if (mode === 'speed') near(tb, .4);
    if (mode === 'delay') near(tb, .4 + value);
    if (mode === 'vertical' && value > 0) assert.ok(tb < ta);
    const landing = lab.sample(s, tb, 'B');
    near(landing.y, .8);
    assert.equal(landing.status, 'flight'); // last pre-impact state, not a fabricated bounce
    assert.equal(lab.sample(s, tb + .001, 'B').status, 'landed');
    assert.equal(lab.sample(s, tb + .001, 'B').vx, null);
    for (let i = 0; i <= 100; i++) {
      const t = tb * i / 100, z = lab.sample(s, t, 'B');
      if (z.status !== 'flight') continue;
      near(z.x, s.vx * z.tau);
      near(z.y, s.uy * z.tau + 5 * z.tau ** 2);
      near(z.vy, s.uy + 10 * z.tau);
      near(z.K + z.U, .5 * s.m * (s.vx ** 2 + s.uy ** 2) + s.m * s.g * s.h);
      states++;
    }
    assert.ok(lab.samples(s).some(t => Math.abs(t - tb) < 1e-9));
    assert.deepEqual(JSON.stringify(lab.samples(s)), JSON.stringify(lab.samples(s)));
  }
}
const b = lab.sample(lab.settings('speed', 4), .2, 'B');
near(b.x, .8); near(b.y, .2); near(b.vx, 4); near(b.vy, 2);
console.log(JSON.stringify({passed:true,flightStates:states,parameterCases:23,absoluteTolerance:1e-9}));
