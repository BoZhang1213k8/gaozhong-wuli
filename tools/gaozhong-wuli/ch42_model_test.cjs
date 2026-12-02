'use strict';
/* Static-only implementation-worker contract check. This file does not execute
 * the numerical kernel or a browser. Product numerical verification belongs to
 * the separately frozen independent oracle and main's explicit authorization. */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const R=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(R,p),'utf8');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let checks=0;
function check(label,fn){fn();checks++;}
const libPath='site/gaozhong-wuli/lib/ch42-lab.js',bytes=fs.readFileSync(path.join(R,libPath)),lib=bytes.toString('utf8');
check('frozen prefix bytes',()=>assert.equal(hash(bytes.subarray(0,5300)),'aca8d794f71773d0deeff59cd50218c3c73c978c9edde0abef22de397cee5d16'));
check('frozen end marker',()=>assert.ok(bytes.subarray(0,5300).toString().endsWith('/* CH42_NUMERIC_KERNEL_END */\n')));
check('library syntax',()=>new vm.Script(lib,{filename:libPath}));
const html=read('site/gaozhong-wuli/ch42/index.html');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(s=>s.trim());
scripts.forEach((s,i)=>check('inline syntax '+i,()=>new vm.Script(s,{filename:'ch42-inline-'+i})));
const source=JSON.parse(read('books/gaozhong-wuli/curriculum23/ch42.json'));
const embedded=JSON.parse(html.slice(html.indexOf('const LESSON23 = ')+'const LESSON23 = '.length,html.indexOf(';\n',html.indexOf('const LESSON23 = '))));
check('source equals embedded',()=>assert.deepEqual(embedded,source));
const order='intro a-predict a-fixed a-observe path a-rebuild1 a-rebuild2 a-transfer a-paper b-predict b-fixed b-observe potential sign b-rebuild1 b-rebuild2 b-transfer b-paper q1 q2 zero reference conditions methodcard review wrap final1 finish'.split(' ');
check('actual 28 beat order',()=>assert.deepEqual(source.beats.map(b=>b.id),order));
check('14 interaction gates',()=>assert.equal(source.beats.filter(b=>b.gate).length,14));
const authorized=JSON.parse(read('books/gaozhong-wuli/review/ch42-interaction-pilot/authorized-questions.json'));
const questions=[...source.beats.filter(b=>b.question).map(b=>b.question),...source.practice];
check('seven exact authorized question objects',()=>assert.deepEqual(questions,authorized));
const narration=JSON.parse(read('content/gaozhong-wuli/ch42/narration.zh.json'));
check('full 12 narration texts source',()=>assert.deepEqual(source.narration_all,narration.beats));
const chapter=read('books/gaozhong-wuli/chapters/ch42.md');
const timingsText=read('site/gaozhong-wuli/ch42/audio/zh/timings.js');
check('timings script syntax',()=>new vm.Script(timingsText));
const timing=JSON.parse(timingsText.slice(timingsText.indexOf('{'),timingsText.lastIndexOf('}')+1));
const ids='intro path potential q1 sign q2 zero methodcard review wrap final1 finish'.split(' ');
check('exact original 12 media IDs',()=>assert.deepEqual(Object.keys(narration.beats),ids));
check('timings same 12 IDs',()=>assert.deepEqual(Object.keys(timing),ids));
for(const id of ids){
 check(id+' complete marked narration in chapter',()=>assert.ok(chapter.includes(narration.beats[id])));
 check(id+' all actual marks in timings',()=>assert.deepEqual(Object.keys(timing[id].marks).sort(),[...narration.beats[id].matchAll(/\[\[(.*?)\]\]/g)].map(m=>m[1]).sort()));
 check(id+' MP3 nonempty',()=>assert.ok(fs.statSync(path.join(R,'site/gaozhong-wuli/ch42/audio/zh',id+'.mp3')).size>1000));
}
const baseline=path.join(R,'books/gaozhong-wuli/review/ch42-interaction-pilot/before-implementation/site/gaozhong-wuli/ch42/audio/zh');
const oldTiming=fs.readFileSync(path.join(baseline,'timings.js'),'utf8');
function segment(text,id){const start=text.indexOf(' "'+id+'": {'),from=text.indexOf('{',start);let depth=0,inString=false,escape=false;for(let i=from;i<text.length;i++){const c=text[i];if(inString){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')inString=false;}else if(c==='"')inString=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0)return text.slice(from,i+1);}throw new Error('unclosed timing '+id);}
for(const id of ['q1','q2','methodcard','final1']){
 check(id+' original MP3 exact bytes',()=>assert.equal(hash(fs.readFileSync(path.join(baseline,id+'.mp3'))),hash(fs.readFileSync(path.join(R,'site/gaozhong-wuli/ch42/audio/zh',id+'.mp3')))));
 check(id+' original timing exact byte segment',()=>assert.equal(segment(timingsText,id),segment(oldTiming,id)));
}
check('E/F independent switches',()=>assert.ok(lib.includes("['showField','显示电场 E 矢量','show-field']")&&lib.includes("['showForce','显示电场力 F 矢量','show-force']")));
check('UI scan is rAF and cleans up',()=>assert.ok(lib.includes('requestAnimationFrame(frame)')&&lib.includes("cancel('leave-or-replay')")));
check('energy signed width',()=>assert.ok(lib.includes('Math.abs(v)*e.scale')&&lib.includes('Math.min(550,end)')));
check('no artificial scientific time label',()=>assert.ok(!lib.includes("'科学 t='")));
console.log(JSON.stringify({status:'static-ready',checks,numericalKernelExecuted:false,productNumericalSuiteRun:false,browserRun:false,teachingAcceptanceClaimed:false}));
