/* Invoke production JS in a VM, export every observation; not an independent reference. */
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const root=path.resolve(__dirname,'../..'),q=path.join(root,'books/gaozhong-wuli/review/ch56-interaction-pilot');
const kernel=path.join(root,'site/gaozhong-wuli/lib/ch56-lab.js'),context=vm.createContext({});vm.runInContext(fs.readFileSync(kernel,'utf8'),context);
const K=context.Ch56Science,ref=JSON.parse(fs.readFileSync(path.join(q,'independent/preimplementation-reference-001/reference.json')));
const n=x=>x.numerator/x.denominator,observations=[];
for(const r of [...ref.A,...ref.B,...ref.transfers]) {
 const request={current_A:n(r.I_A),x_m:n(r.point_m[0]),y_m:n(r.point_m[1]),background_uT:r.background_uT.map(n)},before=JSON.stringify(request);
 const m=K.field(request),again=K.field(request);assert(m.ok);assert.equal(JSON.stringify(request),before);assert.equal(JSON.stringify(m),JSON.stringify(again));
 assert(Object.isFrozen(m)&&Object.isFrozen(m.total_uT)&&Object.isFrozen(m.condition.background_uT));
 const differences={};
 for(const key of ['wire_uT','total_uT','composition_residual_uT']){differences[key]=m[key].map((v,i)=>v-n(r[key][i]));assert(differences[key].every(v=>v===0));}
 differences.magnitude_uT=m.magnitude_uT-n(r.magnitude_uT);assert.equal(differences.magnitude_uT,0);
 assert.equal(m.direction_defined,r.direction_valid);
 assert.equal(m.direction,r.direction===null?null:({'+x':'right','-x':'left','+y':'up','-y':'down'}[r.direction]));
 if(r.angle_deg===null)assert.equal(m.angle_deg,null);else assert.equal((m.angle_deg+360)%360,n(r.angle_deg));
 observations.push({reference_id:r.reference_id,request,model:m,differences,angle_equivalence:'modulo 360 degrees; production atan2 signed, reference 0..360'});
}
const good={current_A:1,x_m:0,y_m:.1,background_uT:[0,0]},invalid=[];
for(const request of [null,[],{}, {...good,current_A:NaN},{...good,current_A:Infinity},{...good,current_A:'1'},{...good,current_A:11},{...good,x_m:0,y_m:0},{...good,x_m:.2,y_m:0},{...good,background_uT:[1]},{...good,background_uT:[0,Infinity]},{...good,background_uT:[21,0]},{...good,background_uT:['4',0]}]){
 const result=K.field(request);assert.equal(result.ok,false);assert(Object.isFrozen(result));invalid.push({request:JSON.stringify(request),result});
}
process.stdout.write(JSON.stringify({our_score:null,kernel_sha256:crypto.createHash('sha256').update(fs.readFileSync(kernel)).digest('hex'),reference_sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(q,'independent/preimplementation-reference-001/reference.json'))).digest('hex'),finite_reference_cases:observations.length,observations,invalid_cases:invalid.length,invalid,limits:['Only 14 independent-reference conditions and 13 input refusals tested. Not arbitrary-space validation or classroom evidence.','Zero-valued truth uses absolute difference, not a fictitious relative percentage.']},null,2)+'\n');
