/* Actual VM calls against the sealed independent reference; no browser or UI claims. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const R=path.resolve(__dirname,'../..'),Q=path.join(R,'books/gaozhong-wuli/review/ch57-interaction-pilot');
const kernel=path.join(R,'site/gaozhong-wuli/lib/ch57-lab.js');
const reference=path.join(Q,'independent/preimplementation-reference-001/reference.json');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const hashes={kernel:sha(kernel),harness:sha(__filename),reference:sha(reference)};
assert.equal(hashes.reference,'a96fc2f01130a17ca3dcd3ccd5cd4fde59de425376c103726303abee819c2a58');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(kernel,'utf8'),context,{filename:kernel});
const K=context.Ch57Science,data=JSON.parse(fs.readFileSync(reference,'utf8'));
const encode=v=>typeof v==='number'&&!Number.isFinite(v)?{type:'number',value:String(v)}:Array.isArray(v)?v.map(encode):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)])):v;
const frozen=v=>!v||typeof v!=='object'||Object.isFrozen(v)&&Object.values(v).every(frozen);
let calls=0;
function invoke(name,request){const before=JSON.stringify(encode(request));calls++;const result=K[name](request);assert.equal(JSON.stringify(encode(request)),before,'input unchanged');assert.ok(frozen(result),'all outputs deeply frozen');return result;}
const rational=s=>{if(s===null)return null;const [n,d='1']=s.split('/');return Number(n)/Number(d);};
const comparisons=[];
function same(got,want,label,tolerance=0){
  if(Array.isArray(want)){assert.equal(got.length,want.length,label);want.forEach((v,i)=>same(got[i],v,label+'['+i+']',tolerance));return;}
  if(typeof want==='number'){const delta=got-want;assert.ok(Number.isFinite(got)&&Math.abs(delta)<=tolerance,label+': '+got+' vs '+want);comparisons.push({label,actual:got,reference:want,delta,absolute_tolerance:tolerance});}
  else assert.equal(got,want,label);
}
const cases=data.cases.map(c=>{
  const e=c.expected,A=c.case_id.startsWith('A'),request=A?{current_A:rational(c.inputs.current_A),alignment:e.perpendicular_to_B?'perpendicular':'parallel'}:{base_theta_deg:c.inputs.base_theta_deg,normal_sign:c.inputs.normal_sign};
  const result=invoke(A?'force':'flux',request),again=invoke(A?'force':'flux',request);
  assert.equal(JSON.stringify(result),JSON.stringify(again),'repeat deterministic');assert.ok(result.ok);
  if(A){
    for(const key of ['force_B_N','external_B_T'])same(result[key],e[key].map(rational),c.case_id+'.'+key);
    for(const key of ['force_B_magnitude_N','external_B_magnitude_T','B_from_perpendicular_ratio_T'])same(result[key],rational(e[key]),c.case_id+'.'+key);
    for(const key of ['force_B_direction','perpendicular_to_B','perpendicular_B_estimate_valid','ratio_invalid_reason'])same(result[key],e[key],c.case_id+'.'+key);
    same(result.current_flow_direction,e.current_flow_direction===null?null:e.current_flow_direction.map(rational),c.case_id+'.current_flow_direction');
  }else{
    for(const [key,expected] of [['cos_theta','cos_theta_exact'],['geometric_projection_area_m2','geometric_projection_area_m2'],['signed_projection_area_m2','signed_projection_area_m2'],['flux_Wb','flux_Wb'],['flux_magnitude_Wb','flux_magnitude_Wb'],['external_B_magnitude_T','external_B_magnitude_T']])same(result[key],rational(e[expected]),c.case_id+'.'+key);
    for(const key of ['formula_angle_deg','surface_parallel_to_B','base_u_cross_v_equals_selected_normal'])same(result[key],e[key],c.case_id+'.'+key);
    // Absolute 1e-15 is set in the first harness for finite irrational geometry, not to fix a failed run.
    for(const [key,expected] of [['selected_normal','selected_normal_exact'],['base_normal','base_normal_exact'],['base_surface_u','base_surface_u_exact'],['base_surface_v','base_surface_v_exact'],['oriented_area_vector_m2','oriented_area_vector_m2_exact']])same(result[key],e[expected].map(v=>Number(v.decimal_text)),c.case_id+'.'+key,1e-15);
    same(result.surface_corners_m,e.surface_corners_m_exact.map(row=>row.map(v=>Number(v.decimal_text))),c.case_id+'.corners',1e-15);
  }
  return {case_id:c.case_id,request,result};
});
assert.equal(cases.length,14);
const base=cases.find(c=>c.case_id==='B-02').result,reverse=cases.find(c=>c.case_id==='B-transfer-normal-reversal').result;
assert.equal(JSON.stringify(base.surface_corners_m),JSON.stringify(reverse.surface_corners_m),'same physical surface');
assert.notEqual(JSON.stringify(cases.find(c=>c.case_id==='B-04').result.surface_corners_m),JSON.stringify(reverse.surface_corners_m),'not the main120 plane');
same(reverse.selected_normal,base.selected_normal.map(x=>x===0?0:-x),'normal reversal');
const invalid=[
  ['force',null],['force',[]],['force',{}],['force',{current_A:NaN,alignment:'perpendicular'}],
  ['force',{current_A:Infinity,alignment:'perpendicular'}],['force',{current_A:'2',alignment:'perpendicular'}],
  ['force',{current_A:true,alignment:'perpendicular'}],['force',{current_A:4.5,alignment:'perpendicular'}],
  ['force',{current_A:5,alignment:'perpendicular'}],['force',{current_A:2}],['force',{current_A:2,alignment:'oblique'}],
  ['flux',null],['flux',[]],['flux',{}],['flux',{base_theta_deg:NaN,normal_sign:1}],
  ['flux',{base_theta_deg:Infinity,normal_sign:1}],['flux',{base_theta_deg:'60',normal_sign:1}],
  ['flux',{base_theta_deg:30,normal_sign:1}],['flux',{base_theta_deg:-60,normal_sign:1}],
  ['flux',{base_theta_deg:60}],['flux',{base_theta_deg:60,normal_sign:0}],['flux',{base_theta_deg:60,normal_sign:true}]
].map(([method,request])=>{const result=invoke(method,request);assert.equal(result.ok,false);return {method,request_typed:encode(request),result};});
const domain=[];
for(let I=-4;I<=4;I++){
  const m=invoke('force',{current_A:I,alignment:'perpendicular'});assert.ok(m.ok);same(m.force_B_N[1],I===0?0:-I/10,'domainI'+I);
  if(I===0)assert.equal(m.B_from_perpendicular_ratio_T,null);else same(m.B_from_perpendicular_ratio_T,.5,'domainRatio'+I,1e-15);
  domain.push(m);
}
for(const theta of [0,60,90,120,180])for(const sign of [1,-1]){
  const m=invoke('flux',{base_theta_deg:theta,normal_sign:sign});assert.ok(m.ok);
  same(m.selected_normal.reduce((a,v)=>a+v*v,0),1,'unit normal',1e-15);assert.ok(m.geometric_projection_area_m2>=0);domain.push(m);
}
assert.equal(sha(kernel),hashes.kernel);assert.equal(sha(__filename),hashes.harness);assert.equal(sha(reference),hashes.reference);
const protectedFiles=JSON.parse(fs.readFileSync(path.join(Q,'before-protected-production.json'),'utf8'));
for(const [p,h] of Object.entries(protectedFiles))assert.equal(sha(path.join(R,p)),h,'protected '+p);
const result={our_score:null,formal_acceptance:false,scope:'pure kernel only; chapter page not integrated or browser-tested',actual_vm_contexts:1,actual_kernel_calls:calls,reference_cases:cases.length,invalid_cases:invalid.length,additional_domain_cases:domain.length,hashes,cases,invalid,domain,numeric_comparisons:comparisons,protected_unchanged:Object.keys(protectedFiles).length,limits:['Finite discrete inputs, no general oblique-wire or arbitrary-angle solver.','Finite irrational geometry absolute tolerance 1e-15; rational reference cases exact as numeric values.','Given model, not experimental evidence, UI, classroom or original-18 acceptance.']};
process.stdout.write(JSON.stringify(result,null,2)+'\n');
