'use strict';
// Product checks for an explicitly authorized future run. Implementation worker: syntax-check only.
const assert = require('node:assert/strict');
const path = require('node:path');
const K = require(path.resolve(__dirname, '../../site/gaozhong-wuli/lib/ch45-lab.js'));
const near = (actual, expected) => {
  if (expected === 0) assert.equal(actual, 0);
  else assert.ok(Math.abs((actual - expected) / expected) < 2e-14, `${actual} != ${expected}`);
};
const nulls = ['t_s','x_m','y_m','vx_m_per_s','vy_m_per_s','ax_m_per_s2','ay_m_per_s2','K_J','current_A'];
for (const [name, arity] of Object.entries({model:2,settings:1,sample:1,samples:1,toCSV:2})) assert.equal(K[name].length, arity);
assert.deepEqual(Object.keys(K), ['model','settings','sample','samples','toCSV']);
assert.ok(Object.isFrozen(K));
for (const mode of ['connected','isolated']) {
  const cfg = K.settings(mode);
  assert.ok(Object.isFrozen(cfg) && Object.isFrozen(cfg.values) && Object.isFrozen(cfg.required));
  assert.equal(cfg.values.length, 17);
  cfg.values.forEach((d, i) => {
    assert.equal(d, (i + 4) / 2000);
    const m = K.model(mode, d), p = K.sample(m);
    const C = 8.85e-12 * .020 / d;
    const U = mode === 'connected' ? 200 : 200 * d / .004;
    const Q = mode === 'connected' ? C * 200 : 8.85e-9;
    const E = mode === 'connected' ? 200 / d : 50000;
    near(m.C_F,C); near(m.Q_C,Q); near(m.U_V,U); near(m.Ex_N_per_C,E);
    near(m.field_energy_J,Q * U / 2); near(m.W_source_J,mode === 'connected' && d !== .004 ? 200 * (Q - 8.85e-9) : 0);
    near(m.W_external_J,m.delta_energy_J - m.W_source_J);
    near(m.plate_attraction_N,.5 * 8.85e-12 * .020 * E * E);
    assert.ok(m.F_left_x_N > 0 && m.F_right_x_N < 0 && m.Q_positive_C > 0 && m.Q_negative_C < 0);
    assert.equal(m.Q_net_C,0); assert.equal(m.phi_right_V,0); assert.equal(p.plate_left_x_m,0); assert.equal(p.plate_right_x_m,d);
    nulls.forEach(key => assert.equal(p[key],null));
    assert.ok(Object.isFrozen(m) && Object.isFrozen(p) && Object.isFrozen(K.samples(m)));
    assert.deepEqual(K.samples(m),[p]);
    if (d === .004) for (const key of ['delta_energy_J','W_source_J','W_external_J']) assert.equal(m[key],0);
    if (mode === 'isolated') {
      assert.equal(m.W_source_J,0); assert.equal(m.Ex_N_per_C,50000);
      assert.equal(m.plate_attraction_N,K.model(mode,.004).plate_attraction_N);
    }
  });
}
for (const bad of [undefined,null,0,new String('connected'),'other','__proto__']) assert.throws(() => K.settings(bad),TypeError);
for (const bad of [undefined,null,'0.004',NaN,Infinity,0,.0040000000001,.0021,new Number(.004)]) assert.throws(() => K.model('connected',bad),RangeError);
assert.throws(() => K.model('connected',.004,'extra'),TypeError);
assert.throws(() => K.settings('connected','extra'),TypeError);
const m=K.model('connected',.004);
for(const fake of [{...m},Object.create(m),JSON.parse(JSON.stringify(m)),null]) {
  assert.throws(()=>K.sample(fake),TypeError); assert.throws(()=>K.samples(fake),TypeError);
}
assert.throws(()=>K.sample(m,null),TypeError);assert.throws(()=>K.samples(m,null),TypeError);
assert.throws(()=>K.toCSV([],new String('summary')),TypeError);assert.throws(()=>K.toCSV([],'' ,'extra'),TypeError);
function parseCSV(csv) {
  const rows=[];let row=[],cell='',quote=false;
  for(let i=1;i<csv.length;i++) {
    const ch=csv[i];
    if(quote){if(ch==='"'&&csv[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quote=false;else cell+=ch;}
    else if(ch==='"')quote=true;
    else if(ch===','){row.push(cell);cell='';}
    else if(ch==='\r'&&csv[i+1]==='\n'){row.push(cell);rows.push(row);row=[];cell='';i++;}
    else cell+=ch;
  }
  return rows;
}
const trials=[];
for(const mode of ['connected','isolated'])for(const d of [.002,.004,.006,.008,.010,.004])trials.push({id:`t${trials.length+1}`,mode,parameter_value:d,complete:true,samples:[{C_F:0}],prediction_reason:'\u0000 −=formula,"quoted"\r\noriginal'});
const csv=K.toCSV([...trials,{complete:false}], ' =latest'),rows=parseCSV(csv),head=rows[0];
assert.equal(csv.charCodeAt(0),0xFEFF);assert.ok(csv.endsWith('\r\n'));assert.equal(rows.length,13);assert.equal(head.length,54);
for(let i=1;i<rows.length;i++) {
  assert.equal(rows[i].length,54);assert.equal(rows[i][head.indexOf('sample_index')],'0');
  nulls.forEach(key=>assert.equal(rows[i][head.indexOf(key)],''));
  assert.ok(rows[i][head.indexOf('prediction_reason')].startsWith("'"));
  assert.ok(Number(rows[i][head.indexOf('C_F')]) > 0);
  assert.ok(!rows[i][head.indexOf('F_right_x_N')].startsWith("'"));
  assert.equal(rows[i][head.indexOf('summary_scope')],'latest-session-summary; not contemporaneous per trial');
}
for(const raw of ['=1','+1','-1','@x','−1',' \t=1','\u0000=1','\n-1']) {
  const [h,r]=parseCSV(K.toCSV([{...trials[0],prediction_reason:raw}],''));
  assert.equal(r[h.indexOf('prediction_reason')],"'"+raw);
}
assert.throws(()=>K.toCSV([{mode:'wrong',parameter_value:.004,complete:true}],''),TypeError);
assert.throws(()=>K.toCSV([{mode:'connected',parameter_value:0,complete:true}],''),RangeError);
process.stdout.write('ch45 product checks passed: 34 endpoints, API identity/arity, exact zeros, static nulls, 12 rows/54 columns, CSV text shielding.\n');
