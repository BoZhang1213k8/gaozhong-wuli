"""第19课制作端冻结：核验保护基线并记录本课全部文件及制作证据SHA。"""
import datetime
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch19'
CORE = ['site/gaozhong-wuli/ch19/index.html',
        'site/gaozhong-wuli/ch19/audio/zh/timings.js',
        'content/gaozhong-wuli/ch19/narration.zh.json']
E2E = 'tools/gaozhong-wuli/e2e_audit.py'
ADDED_LINE = '    "ch19": {"q1": ["2"], "q2": ["2"], "final1": ["=690", "=-1,-3", "=0,1500", "=50,2", "2"]},\n'
EXTERNAL = 'books/gaozhong-wuli/review/volume1-final/registered18/delivery-audit.json'
EXTERNAL_SHA = '20637716db2ec6ee0382e130732a496089fe7d0fe244f3c885d95ae70a7c84f2'

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def manifest(paths):
    return {str(p.relative_to(ROOT)): sha(p) for p in sorted(paths) if p.is_file()}

def write(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

def compare(name):
    baseline = json.loads((OUT / name).read_text())
    changes = []
    for name, expected in baseline.items():
        path = ROOT / name
        actual = sha(path) if path.exists() else None
        if actual != expected:
            changes.append({'file': name, 'expected': expected, 'actual': actual})
    return baseline, changes

before, changed = compare('protected-before.json')
legacy, legacy_changed = compare('legacy-evidence-protected.json')
text = (ROOT / E2E).read_text()
assert text.count(ADDED_LINE) == 1
original_sha = hashlib.sha256(text.replace(ADDED_LINE, '').encode()).hexdigest()
assert original_sha == before[E2E]
assert [x['file'] for x in changed] == [E2E]
assert len(legacy_changed) == 1
assert legacy_changed[0]['file'] == EXTERNAL and legacy_changed[0]['actual'] == EXTERNAL_SHA
core = manifest(ROOT / p for p in CORE)
reports = {}
for name in ['layout', 'physics', 'questions', 'sync', 'audio', 'standard']:
    report = json.loads((OUT / (name + '.json')).read_text())
    assert report['passed'] and report['sha_unchanged']
    assert report['sha_before'] == core == report['sha_after']
    reports[name] = {'file': str((OUT / (name + '.json')).relative_to(ROOT)),
                     'checks': len(report['checks']), 'passed': True,
                     'core_sha_unchanged': True}
processes = subprocess.check_output(['ps', '-axo', 'pid=,command='], text=True).splitlines()
active = [line.strip() for line in processes
          if 'python' in line.lower() and any(s in line for s in
             ['ch19_self_review.py', 'ch19_standard_checks.py', 'e2e_audit.py'])]
assert not active, active
protection = {'schema': 'ch19-protection-final-v1', 'passed_with_authorized_exceptions': True,
              'initial_baseline_count': len(before), 'initial_unchanged_count': len(before)-len(changed),
              'initial_changes': changed,
              'e2e_authorized_append': {'file': E2E, 'added_line': ADDED_LINE,
                 'diff': '@@ ANSWERS @@\n+' + ADDED_LINE,
                 'original_logic_sha_after_removing_exact_line': original_sha,
                 'matches_original_sha': True},
              'legacy_baseline_count': len(legacy), 'legacy_unchanged_count': len(legacy)-len(legacy_changed),
              'legacy_baseline_timing': '制作期间较晚补存；不声称制作前已保存全部旧证据。',
              'legacy_changes': legacy_changed,
              'external_change_authorization': {'file': EXTERNAL,
                'actor': 'main', 'confirmed': True,
                'reason': '主协调确认仅追加stable_directory_visual目录稳态截图说明，原导航及原始结论未变；制作端未修改或还原。'},
              'baseline_sha': manifest([OUT/'protected-before.json', OUT/'legacy-evidence-protected.json']),
              'active_test_processes': active}
write('protection-final.json', protection)
visual = json.loads((OUT/'visual-review.json').read_text())
assert len(visual['images']) == 56 and not visual['blocking_findings']
for image in visual['images']:
    assert (ROOT/image).is_file()
course_paths = list((ROOT/'site/gaozhong-wuli/ch19').rglob('*'))
course_paths += list((ROOT/'content/gaozhong-wuli/ch19').rglob('*'))
course_paths += [ROOT/'books/gaozhong-wuli/chapters/ch19.md']
evidence_paths = [p for p in OUT.rglob('*') if p.name != 'freeze.json']
evidence_paths += list((ROOT/'tools/gaozhong-wuli').glob('ch19_*'))
freeze = {'schema': 'ch19-maker-freeze-v1', 'status': 'maker_frozen_pending_independent',
          'chapter': 'ch19', 'title': '4.6 超重和失重',
          'frozen_at': datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).isoformat(),
          'registration': '未登记；由main接手独审及后续登记',
          'maker_write_policy': '冻结后停止写入；仅接受main统一返修',
          'beats': 15, 'lecture_beats': 11, 'questions': 7,
          'duration_seconds_including_hold_excluding_question_wait': 294.696,
          'voice': {'name': 'zh-CN-YunyangNeural', 'rate': '-2%'},
          'core_sha256': core, 'course_files_sha256': manifest(course_paths),
          'authorized_shared_tool_sha256': manifest([ROOT/E2E]),
          'protected_initial_sha256': before, 'protected_legacy_evidence_sha256': legacy,
          'protection_result': protection,
          'reports': reports,
          'coverage': ['1040真实playing+CC布局样本、3120断言，双浏览器双尺寸、全部11讲授cue及mark边界。',
                       '670物理检查：真实CTM、矢量、同钟、轨迹差分、零箭、上下行末态、蹲起脚点和独立下落。',
                       '28次七题错→对、104断言；首分、回访、R重播、重启、进度和题卡边界。',
                       '254同步检查：原旁白、字幕、词缓存、媒体时长、marks；确定时刻快照±1ms。',
                       '75媒体检查：15次完整ffmpeg解码、双浏览器30次从零到ended真实播放；非人工听音。',
                       '全19课lint、ch19双浏览器check、blank及现有e2e通过。',
                       '教材官方page-0105至0108亲自实读；52张终版拼图及4张原图亲看。'],
          'visual_review_images': visual['images'],
          'warnings': ['Chromium标准check一类动态rel=expect #bar解析警告，重复16次；Firefox无该警告。',
                       '共享字幕ui使用P.t+0.05预读，紧邻分段前字幕可提前最多50ms；保留原cue/mark/MP3，未改共享库或添加本课偏移。',
                       '5238旧证据中1项由main授权外部更新，具体前后SHA与原因见保护结果。'],
          'historical_findings': ['初版crouch SVG路径缺空格，已修复；free首帧支持箭已删除。',
                                  'Firefox图例实测碰撞约2.35px，N/mg基线改为65px间距；终版布局零碰撞。',
                                  '初版小步长差分受三位像素量化放大出现28误报，改采样步长后670项通过，物理参数未改。',
                                  '三个history目录完整保留初版和已移除字幕偏移试验；不混作终版通过证据。'],
          'limits_and_not_tested': ['人工实时听音', '穷尽每帧', 'MP4导出',
                                  '全课Firefox性能及静止段量化（未跑perf/still）',
                                  '未另采真实媒体恰好跨每个mark的专项短时样本；±1ms是确定时刻快照。',
                                  'free为静态受力示意及下落/制动分段方程，未制作完整自由落体后制动动画。'],
          'evidence_files_sha256': manifest(evidence_paths),
          'hash_scope_note': '所有本课课程文件、review/ch19全部文件（含历史，排除freeze自身）及tools/ch19_*均列SHA。'}
write('freeze.json', freeze)
print(json.dumps({'freeze': str(OUT/'freeze.json'), 'freeze_sha256': sha(OUT/'freeze.json'),
                  'core_sha256': core, 'course_files': len(freeze['course_files_sha256']),
                  'evidence_files': len(freeze['evidence_files_sha256']),
                  'initial_unchanged': 339, 'authorized_e2e_append': 1,
                  'legacy_unchanged': 5237, 'authorized_main_external_change': 1}, ensure_ascii=False))
