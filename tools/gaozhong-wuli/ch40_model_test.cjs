/* Local static/VM contract checks only. No model()/sample() numerical suite is run here. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const code=read('site/gaozhong-wuli/lib/ch40-lab.js'),marker='/* CH40_KERNEL_END */\n',end=code.indexOf(marker)+marker.length;
assert.equal(Buffer.byteLength(code.slice(0,end)),4181);
assert.equal(crypto.createHash('sha256').update(code.slice(0,end)).digest('hex'),'e03ba159e770a324cde210bdba888f6d23ed1cdd00fd9116afec037296b89b8c');
const html=read('site/gaozhong-wuli/ch40/index.html'),inline=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(code);new vm.Script(inline);
const source=JSON.parse(read('books/gaozhong-wuli/curriculum23/ch40.json')),narration=JSON.parse(read('content/gaozhong-wuli/ch40/narration.zh.json')),chapter=read('books/gaozhong-wuli/chapters/ch40.md');
const context=vm.createContext({document:{},boot(){},finishCard(){},console});context.window=context;
vm.runInContext(code,context);vm.runInContext(inline,context);
const embedded=vm.runInContext('LESSON23',context),beats=context.CH40_BEATS;
assert.equal(Object.isFrozen(context.Ch40Lab),true);assert.equal(context.Ch40Lab.columns.length,24);
assert.deepEqual(JSON.parse(JSON.stringify(embedded)),source);assert.deepEqual(source.book_pages,[11,17]);
assert.equal(Object.keys(narration.beats).length,12);assert.deepEqual(source.narration_all,narration.beats);
for(const [id,text]of Object.entries(narration.beats)){assert(chapter.includes(text),id+' marked narration absent from chapter');assert(fs.statSync(path.join(root,'site/gaozhong-wuli/ch40/audio/zh',id+'.mp3')).size>0);}
assert.equal(beats.length,26);assert.equal(beats.filter(b=>b.gate).length,14);
assert.equal(context.Ch40UI.guardStep(25),1);context.Ch40UI.setTeacher(true);assert.equal(context.Ch40UI.guardStep(25),25);assert.equal(Object.keys(context.Ch40UI.state.complete).length,0);
assert(inline.includes('Ch40UI.state.view.p.remove();V23.askPractice(LESSON23,done);Ch40UI.practiceBoundary();'));
const condition=code.match(/const condition='([^']+)'/)[1];assert(condition.includes('E_abs=k|Q|/r²'));assert(!condition.includes('1/4'));
for(const id of ['ch40-show-field-vectors','ch40-show-force-vectors','ch40-control','ch40-run','ch40-reset','ch40-replay','ch40-export-csv','ch40-export-log'])assert(code.includes(id),id);
console.log(JSON.stringify({status:'passed',scope:'source consistency, frozen prefix identity, syntax, VM declarations/guard metadata; no DOM rendering or numerical product suite',media:'existence only; ffmpeg decode separately',beats:26,gates:14,narrations:12,csvColumns:24},null,2));
