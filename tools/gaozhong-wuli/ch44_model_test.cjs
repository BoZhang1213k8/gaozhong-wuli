// Static source/protection checks only. Does not require/import/run Ch44Lab.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const hash = blob => crypto.createHash('sha256').update(blob).digest('hex');
const EXPECTED = {
  "prefix": "40c5da5039145f7cef46e03b3dde580e6975507cc519bbd7bf91179d4704d9b0",
  "questions": "93bbbf82db6d7173a1a5a838bbddc042ad50b076503394e029a10f81f59208e8",
  "protected": [
    "q1",
    "q2",
    "methodcard",
    "review",
    "wrap",
    "final1"
  ],
  "audio": {
    "q1": "fa6c927816aa8f8da2ca0f6c93768dbfa6a4250447f74edcf2a9bbaee1b9f68f",
    "q2": "e35441cc154988d52fce8e636c8749f2aac8a0cfbb8803ded1e674d79e064b28",
    "methodcard": "a3a6fd477490b81297b8228daaa6541a4db54fe889f28adcc9a5ca7a4c169eee",
    "review": "510d7950d4e2ecc63b14da9bd40824da07512d1461c2c90869f09cbcf34faf33",
    "wrap": "3b072ed13026de66a8fc18e1b4932baf4ab168b49ab2bdc74311ac03a22ab380",
    "final1": "0e599ff19065e617af27b064f5f9ec37dfe5e6830f327b874292a5d5acec1f04"
  },
  "timing": {
    "public": {
      "q1": "fefdd22a60505e2dfd2979cb914d8d5213f3c7cfc71bd1c870ef67fd61e4a9fd",
      "q2": "b223a34f9ee9a090610d3286afa102afb7bbc54ac5875d3b68b1f2cc22bd33b0",
      "methodcard": "a48dbc749131f5cb5b363e2910b2decedadf35e75d3b9d6df1c3fafa4170a889",
      "review": "f1f9bdf4904c6e9a20a6d40b159933ce61adf2706e700bc11270d2196c13f97e",
      "wrap": "68b6e7b40d509a694a1786f98425e29c5e24e6218ff53ba6a8cfea0f120d0c86",
      "final1": "55042aa08af91c2680a40e14e6d26c0581d4f9a6ce543eeeb544f45be872e379"
    },
    "cache": {
      "q1": "6faf62ea2c23a1dec3c3e4c9d7fd387dfa0d956b4df2452f4ebb9e4a98c86799",
      "q2": "ebef31ac828af22b403528fdc0167594734d0cf7fda020ae7d51cb2c31cf83ac",
      "methodcard": "b34d733632face093123621a71348c10aa78e440fc64fc13f09064cf7d4fcca3",
      "review": "17427591dccff2a2010ec84039a7ef255e8140cdd66b45624822026906969782",
      "wrap": "c6538b5e1cbddbeb848e43f54ee4ec790a01e9ee9d5c811838e39c3a8f68e7b8",
      "final1": "7ce9f9830f8ab13a45142e694af9ea7eaa0222359cb0d05998f86238c97b5b01"
    }
  },
  "order": [
    "intro",
    "a-predict",
    "a-fixed",
    "a-observe",
    "formula",
    "direction",
    "projection",
    "a-rebuild1",
    "a-rebuild2",
    "a-transfer",
    "a-paper",
    "b-predict",
    "b-fixed",
    "b-observe",
    "unit",
    "b-rebuild1",
    "b-rebuild2",
    "b-transfer",
    "b-paper",
    "q1",
    "q2",
    "nonuniform",
    "conditions",
    "methodcard",
    "review",
    "wrap",
    "final1",
    "finish"
  ]
};
const checks = [];
function check(name, action) { action(); checks.push({ name, result: 'passed', scope: 'static-only' }); }
function rawBlocks(text) {
  const result = {};
  let pos = text.indexOf('{') + 1;
  const space = () => { while (/\s/.test(text[pos])) pos++; };
  while (pos < text.length) {
    space();
    if (text[pos] === ',') { pos++; continue; }
    if (text[pos] === '}') break;
    const match = /^"((?:[^"\\]|\\.)*)"\s*:\s*/.exec(text.slice(pos));
    assert.ok(match, 'top-level timing entry key');
    const key = JSON.parse('"' + match[1] + '"'); pos += match[0].length;
    const start = pos;
    let depth = 0, quoted = false, escaped = false;
    do {
      const char = text[pos++];
      if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; }
      else if (char === '"') quoted = true;
      else if (char === '{' || char === '[') depth++;
      else if (char === '}' || char === ']') depth--;
    } while (depth > 0 && pos < text.length);
    result[key] = text.slice(start, pos);
  }
  return result;
}
const file = fs.readFileSync(path.join(root,'site/gaozhong-wuli/lib/ch44-lab.js'));
const source = file.toString('utf8');
const html = read('site/gaozhong-wuli/ch44/index.html');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const lesson = JSON.parse(read('books/gaozhong-wuli/curriculum23/ch44.json'));
const embedded = JSON.parse(/const LESSON23 = ([\s\S]*?);\nconst BEATS/.exec(inline[0])[1]);
const narration = JSON.parse(read('content/gaozhong-wuli/ch44/narration.zh.json'));
const timingText = read('site/gaozhong-wuli/ch44/audio/zh/timings.js');
const timings = JSON.parse(timingText.slice(timingText.indexOf('{'),timingText.lastIndexOf('}')+1));
const cache = JSON.parse(read('content/gaozhong-wuli/ch44/narration.zh.timings.json'));
check('Bound 8629-byte kernel prefix and exact LF markers', () => {
  assert.equal(hash(file.subarray(0,8629)), EXPECTED.prefix);
  assert.ok(source.startsWith('// CH44_KERNEL_BEGIN\n'));
  assert.ok(file.subarray(0,8629).toString('utf8').endsWith('// CH44_KERNEL_END\n'));
  assert.equal(file.subarray(0,8629).includes(13),false);
  assert.ok(source.slice(source.indexOf('// CH44_UI_APPEND_BEGIN')).includes('// CH44_UI_APPEND_END'));
});
check('JavaScript parsing without evaluation', () => {
  new vm.Script(source, { filename: 'ch44-lab.js' });
  inline.forEach(code => new vm.Script(code, { filename: 'ch44-inline.js' }));
  new vm.Script(timingText, { filename: 'ch44-timings.js' });
});
check('Source and embedded lesson are identical, 28 beats / 14 gates / 2 read-only / 12 media', () => {
  assert.deepEqual(lesson,embedded);
  assert.equal(lesson.interaction_sequence.length,28);
  assert.equal(lesson.interaction_sequence.filter(b=>b.kind==='gate').length,14);
  assert.equal(lesson.interaction_sequence.filter(b=>b.kind==='readonly').length,2);
  assert.equal(lesson.interaction_sequence.filter(b=>b.kind==='media').length,12);
  assert.deepEqual(lesson.interaction_sequence.map(b=>b.id),EXPECTED.order);
  assert.deepEqual(lesson.book_pages,[35,37]);
});
check('All original 7 full question objects preserved', () => {
  const questions = lesson.beats.filter(b=>b.question).map(b=>b.question).concat(lesson.practice);
  assert.equal(questions.length,7); assert.equal(hash(JSON.stringify(questions)),EXPECTED.questions);
});
check('Exactly 12 narration/media IDs and all marks have real timing entries', () => {
  assert.equal(Object.keys(narration.beats).length,12);
  assert.deepEqual(Object.keys(timings).sort(),Object.keys(narration.beats).sort());
  for (const [id,text] of Object.entries(narration.beats)) {
    assert.ok(cache[id].words.length>0);
    for (const mark of text.matchAll(/\[\[(\w+)\]\]/g)) assert.equal(typeof timings[id].marks[mark[1]],'number');
    assert.ok(fs.statSync(path.join(root,`site/gaozhong-wuli/ch44/audio/zh/${id}.mp3`)).size>0);
  }
});
check('Protected 6 MP3s and public/cache timing raw literal blocks unchanged', () => {
  const pub = rawBlocks(timingText), priv = rawBlocks(read('content/gaozhong-wuli/ch44/narration.zh.timings.json'));
  for (const id of EXPECTED.protected) {
    assert.equal(hash(fs.readFileSync(path.join(root,`site/gaozhong-wuli/ch44/audio/zh/${id}.mp3`))),EXPECTED.audio[id]);
    assert.equal(hash(pub[id]),EXPECTED.timing.public[id]);
    assert.equal(hash(priv[id]),EXPECTED.timing.cache[id]);
  }
});
check('Chapter local UI structure and non-certifying paper/finish wiring', () => {
  const css = read('site/gaozhong-wuli/ch44/lab.css');
  assert.ok(css.includes('#ch44-canvas[data-beat="final1"] { display:none; }'));
  assert.ok(source.includes('if (!controlsLocked) parameter = cfg.default;'));
  assert.ok(source.includes("['v', 'v：速度 / (m/s)']"));
  assert.ok(source.includes("['a', 'a：加速度 / (m/s²)']"));
  assert.ok(!/\bfinishCard\s*\(/.test(source+inline.join('')));
  assert.ok(source.includes('completionVerified: false'));
  assert.ok(source.includes("a.href = 'paper-tasks.md'"));
  assert.ok(fs.existsSync(path.join(root,'site/gaozhong-wuli/ch44/paper-tasks.md')));
});
process.stdout.write(JSON.stringify({ scope:'static-source-only; no browser or product model evaluation', checks, productNumericalSuiteRun:false, browserRun:false, teachingPassClaim:false },null,2)+'\n');
