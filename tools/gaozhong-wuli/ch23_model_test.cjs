const fs = require('fs');
const vm = require('vm');
const assert = require('node:assert/strict');
const lab = vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch23-lab.js', 'utf8') + '\nC23LAB;', { INQUIRY: { create: () => ({}) } });
const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
let states = 0, cases = [];
for (let v = 0; v <= 12; v += .5) {
  const s = lab.model(v), f = lab.sample(s, s.end);
  const expected = v < 4 ? 'ground' : v === 4 ? 'foot-contact' : v < 8 ? 'wall-contact' : v === 8 ? 'top-contact' : 'ground';
  assert.equal(s.event, expected);
  if (expected === 'ground') { near(f.y, 20); near(s.end, 2); }
  else near(f.x, 8);
  if (expected === 'top-contact') { near(f.y, 5); near(s.end, 1); }
  if (expected === 'foot-contact') { near(f.y, 20); near(s.end, 2); }
  for (let i = 0; i <= 100; i++) {
    const t = s.end * i / 100, z = lab.sample(s, t);
    near(z.x, v * t); near(z.y, 5 * t * t); near(z.vy, 10 * t);
    near(z.speed ** 2, v ** 2 + 100 * t * t);
    near(z.K + z.U, .5 * v * v + 200);
    assert.ok(z.y <= 20 + 1e-9);
    if (s.event.includes('contact')) assert.ok(z.x <= 8 + 1e-9);
    states++;
  }
  assert.deepEqual(JSON.stringify(lab.times(s)), JSON.stringify(lab.times(s)));
  const raw = lab.csv([s]); assert.equal(raw.headers.length, raw.rows[0].length);
  assert.equal(raw.rows.at(-1)[3], 'pre-impact');
  cases.push({ v0: v, event: s.event, t: s.end, x: f.x, y: f.y });
}
// Both boundaries change the physical event on either side, rather than being arbitrary range endpoints.
assert.equal(lab.model(4 - 1e-5).event, 'ground');
assert.equal(lab.model(4 + 1e-5).event, 'wall-contact');
assert.equal(lab.model(8 - 1e-5).event, 'wall-contact');
assert.equal(lab.model(8 + 1e-5).event, 'ground');
for (const v of [2, 10]) {
 const s=lab.model(v,false);near(s.end,2);near(lab.sample(s,2).x,2*v);
}
console.log(JSON.stringify({passed:true,states,parameterCases:cases.length,cases}));
