/* Static delivery checks only. Numerical product suite belongs to the authorized independent reviewer. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const vm=require('node:vm');
const child=require('node:child_process');
if(process.argv.length!==3||process.argv[2]!=='--static-only')throw new Error('Use --static-only; this checker never runs the product numerical suite or a browser.');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),json=p=>JSON.parse(read(p)),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const review='books/gaozhong-wuli/review/ch41-interaction-pilot/';
const source=json('books/gaozhong-wuli/curriculum23/ch41.json'),html=read('site/gaozhong-wuli/ch41/index.html'),lab=read('site/gaozhong-wuli/lib/ch41-lab.js');
const embedded=JSON.parse(html.split('const LESSON23 = ')[1].split(';\nwindow.CH41_SOURCE=LESSON23;')[0]);
const inline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
new vm.Script(lab);inline.forEach(code=>new vm.Script(code));
const bytes=fs.readFileSync(path.join(root,'site/gaozhong-wuli/lib/ch41-lab.js'));
assert.equal(hash(bytes.subarray(0,6126)),'0180a873765587febf47aa19800ce7a6e914908a2785c8366f6e81d39581729e');
assert.equal(bytes.subarray(0,6126).toString().endsWith('/* CH41_NUMERIC_KERNEL_END */\n'),true);
assert.deepEqual(embedded,source);assert.deepEqual(source.book_pages,[18,22]);
const qs=[...source.beats.filter(b=>b.question).map(b=>b.question),...source.practice],authorized=json(review+'authorized-questions.json'),original=json(review+'original-questions.json');
assert.deepEqual(qs,authorized);assert.equal(qs.length,7);
const oldQs=Array.isArray(original)?original:original.questions;
assert.ok(Array.isArray(oldQs),'original question set shape');
const changed=qs.filter(q=>JSON.stringify(q)!==JSON.stringify(oldQs.find(old=>old.id===q.id))).map(q=>q.id);
assert.deepEqual(changed,['p-3']);assert.deepEqual(qs.find(q=>q.id==='p-3'),json(review+'question-correction-policy.json').new);
const narration=json('content/gaozhong-wuli/ch41/narration.zh.json'),chapter=read('books/gaozhong-wuli/chapters/ch41.md');
assert.equal(Object.keys(narration.beats).length,12);assert.deepEqual(source.narration_all,narration.beats);assert.deepEqual(embedded.narration_all,narration.beats);
const cache=json('content/gaozhong-wuli/ch41/narration.zh.timings.json'),runtimeText=read('site/gaozhong-wuli/ch41/audio/zh/timings.js'),runtime=JSON.parse(runtimeText.slice(runtimeText.indexOf('{'),runtimeText.lastIndexOf('}')+1));
assert.deepEqual(Object.keys(runtime).sort(),Object.keys(narration.beats).sort());
const baseline=json(review+'baseline-manifest.json');
const preserved=['q1','q2','final1'],media=[];
function objectLiteral(text,key){const match=new RegExp('"'+key+'"\\s*:\\s*').exec(text);assert.ok(match);let start=match.index+match[0].length,depth=0,quote=false,escape=false;for(let i=start;i<text.length;i++){const c=text[i];if(quote){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')quote=false;continue;}if(c==='"'){quote=true;continue;}if(c==='{')depth++;if(c==='}'&&--depth===0)return text.slice(start,i+1);}throw new Error('unclosed object');}
const oldCacheText=read(review+'before-implementation/content/gaozhong-wuli/ch41/narration.zh.timings.json'),oldRuntimeText=read(review+'before-implementation/site/gaozhong-wuli/ch41/audio/zh/timings.js');
for(const [id,text]of Object.entries(narration.beats)){
 assert.ok(chapter.includes('### '+id+'\n\n'+text+'\n'),'full marked chapter narration '+id);
 const clean=text.replace(/\[\[\w+\]\]/g,'');
 assert.equal(runtime[id].cues.map(c=>c[1]).join(''),clean,'runtime captions '+id);
 assert.equal(cache[id].cues.map(c=>c[1]).join(''),clean,'cache captions '+id);
 for(const mark of text.matchAll(/\[\[(\w+)\]\]/g)){assert.ok(Number.isFinite(runtime[id].marks[mark[1]]),'runtime mark '+id+'.'+mark[1]);assert.ok(runtime[id].marks[mark[1]]>=0&&runtime[id].marks[mark[1]]<runtime[id].dur);assert.equal(cache[id].marks[mark[1]],runtime[id].marks[mark[1]]);}
 const rel='site/gaozhong-wuli/ch41/audio/zh/'+id+'.mp3',sha=hash(fs.readFileSync(path.join(root,rel))),unchanged=sha===baseline[rel];assert.equal(unchanged,preserved.includes(id),'actual revoice '+id);
 const duration=Number(child.execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',path.join(root,rel)],{encoding:'utf8'}).trim());assert.ok(duration>0&&Math.abs(duration-runtime[id].dur)<.02,'duration '+id);
 if(preserved.includes(id)){assert.equal(objectLiteral(runtimeText,id),objectLiteral(oldRuntimeText,id),'literal runtime preservation '+id);assert.equal(objectLiteral(read('content/gaozhong-wuli/ch41/narration.zh.timings.json'),id),objectLiteral(oldCacheText,id),'literal source timing preservation '+id);}
 media.push({id,sha256:sha,revoiced:!unchanged,duration_s:duration,heard:false});
}
const protectedFiles=json(review+'before-implementation-protected.json'),shared=Object.entries(protectedFiles).filter(([p])=>p.startsWith('site/gaozhong-wuli/lib/'));
assert.equal(shared.length,8);for(const [p,sha]of shared)assert.equal(hash(fs.readFileSync(path.join(root,p))),sha,'sealed shared '+p);
const result={status:'static-only checks passed',scope:['JS parse without execution','frozen numeric byte prefix','curriculum/runtime exact JSON','7 authorized question objects, six unchanged and p-3 only exact correction','12 full marked narrations in source/runtime/manuscript','runtime/cache captions/marks; 12 ffprobe MP3 durations','9 changed MP3 hashes and 3 unchanged MP3 + literal timing fragments','eight sealed shared library hashes'],product_numerical_suite_run:false,browser_run:false,teaching_acceptance:false,media};
process.stdout.write(JSON.stringify(result,null,2)+'\n');
