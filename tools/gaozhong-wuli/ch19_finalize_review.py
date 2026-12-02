"""Consolidate completed, read-only ch19 independent evidence without rerunning browsers."""
import datetime
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch19-independent'
def read(path):
    return json.loads((ROOT / path).read_text())
def write(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
def sha(path):
    return hashlib.sha256((ROOT / path).read_bytes()).hexdigest()

scope = read(str(OUT.relative_to(ROOT) / 'personal-visual-scope.json'))
assign = read('books/gaozhong-wuli/review/volume1-final/preflight19/visual-assignments.json')
static = read(str(OUT.relative_to(ROOT) / 'static-chromium.json'))
audits = {b: read(str(OUT.relative_to(ROOT) / ('audit-' + b + '.json'))) for b in ['chromium', 'firefox']}
audio = {b: read(str(OUT.relative_to(ROOT) / ('audio-' + b + '.json'))) for b in ['chromium', 'firefox']}
triage = read(str(OUT.relative_to(ROOT) / 'audio-assertion-triage.json'))
baseline = read(str(OUT.relative_to(ROOT) / 'textbook-baseline.json'))
integrity = read(str(OUT.relative_to(ROOT) / 'final-integrity.json'))
overview = [x for d in audits.values() for x in d['sheets']]
all_audio = [x for d in audio.values() for x in d['sheets']]
assert len(overview) == 30 and len(set(all_audio)) == 96
assert set(scope['assigned32']).issubset(scope['personal_audio_sheets'])

observations = [
    '已亲看全部22张物理/overview及8张题卡拼图；本人亲看55张实播拼图，含content_reviewer分配的全部32张。',
    '原尺寸核对p3两浏览器四位数1500显示与解析，1280双行字幕、蹲起双脚、脱离末态与free方程；未见遮挡、越界、零支持残箭或受力对象错误。',
    '升降电梯末态停稳、蹲起脚接秤、脱离后间隙增长与仍下落说明明确；free明确为静态受力示意。',
    '拼图末尾不足六帧时的灰色空格属于拼图排版；fade过程中浅色文字属渐显取样。',
    '冻结seek截图在Firefox可带暂停层或前拍字幕残留，音画结论依据真实播放日志与实播截图，未用暂停seek字幕证明同步。'
]
visual = {
    'schema': 'ch19-independent-visual-v1', 'reviewer': 'content_reviewer',
    'completed_at': datetime.datetime.now().astimezone().isoformat(),
    'decision': 'passed_in_inspected_scope', 'blocking_findings': [],
    'personal_overview_and_question_sheets': overview,
    'personal_audio_sheets': scope['personal_audio_sheets'],
    'assigned32_completed': scope['assigned32'],
    'personal_original_images_and_detail': scope['originals'],
    'image_sha256': {p: sha(p) for p in overview + scope['personal_audio_sheets'] + scope['originals']},
    'observations': observations,
    'limits': ['亲看拼图与所列原图，不是人工穷尽每帧或人工听音。团队实播拼图96张的分工证据在正式verdict中单列。']
}
write('visual-inspection.json', visual)

gate_details = {
    'W01': ('G、视重、压力/支持对象与第三定律分清；a=0和两力条件明确。', ['measure', 'apparent', 'law', '支持压力真实反向等长/压力起点在秤面']),
    'W02': ('地面惯性系向上为正；N−mg=ma及N=m(g+a)正确，m50/g10与标度一致。', ['law', 'liftup', 'liftdown', '真实支持重力箭/N显示同钟']),
    'W03': ('四种升降由加速度分类；v0可a非零；匀速与停稳常重。', ['four', 'q1', 'q2', '七题独算与实答']),
    'W04': ('332真实DOM/CTM样本含分段边界；一二阶差分、端点、位置/速度连续、a/N同钟通过。', ['audit-chromium.json', 'audit-firefox.json']),
    'W05': ('完全失重N0、mg500保留；free零支持无残箭且为静态受力图；近地轨道共同下落定性恰当。', ['free', 'boundary', 'free静态零支持与重力']),
    'W06': ('a地板=−15时人脱离后a=−10、N0；分别二次轨迹与差分通过，末态注明仍在下落。', ['boundary', '人地板独立下落/独立轨迹差分/间隙非负']),
    'W07': ('测m与当地g及地面静止平衡两途径保留；秤用N而非混淆kg。', ['measure', 'chapters/ch19.md']),
    'W08': ('完整上/下行、蹲起前后阶段保留；跳楼机两段衔接由v平方核算；教案明确教材拓展取舍。', ['liftup', 'liftdown', 'crouch', 'free', 'p-3']),
    'W09': ('7题独算答案2、2、690、−1/−3、0/1500、50/2、2；两浏览器双尺寸28次错转对且首分保留，反馈正确。', ['independent_solutions', 'audit-chromium.json#questions', 'audit-firefox.json#questions']),
    'W10': ('近地轨道仅共同下落概念；水瓶/蹦极/手机/火箭负荷不展开，教案明示且未冒称覆盖。', ['free', 'books/gaozhong-wuli/chapters/ch19.md']),
    'W11': ('4.6为必修一末节，教材0109仅确认章末复习边界；完成卡返回目录，未自行制作或登记ch20。', ['textbook-baseline.json#read_scope', '完成卡目录链接', 'ch19完成进度'])
}
gates = [dict(g, status='pass', finding=gate_details[g['id']][0], evidence=gate_details[g['id']][1]) for g in baseline['scientific_gates']]
summaries = {}
for b in ['chromium', 'firefox']:
    d = audio[b]
    summaries[b] = {
        'browser_version': d['browser_version'],
        'audit_checks': len(audits[b]['checks']), 'audit_raw_failures': len(audits[b]['failures']),
        'geometry_samples': len(audits[b]['geometry']), 'question_traversals': len(audits[b]['questions']), 'replays': len(audits[b]['replay']),
        'audio_checks': len(d['checks']), 'audio_raw_failures': len(d['failures']),
        'classified_false_positives': triage['browsers'][b]['classified_hold_false_positives'],
        'layout_samples': len(d['layout']), 'nonended_live_samples': sum(not x['audio']['ended'] for x in d['layout']),
        'complete_playbacks': len(d['playback']),
        'captured_targets': sum(x['captured_targets'] for x in d['playback']), 'target_count': sum(x['target_count'] for x in d['playback']),
        'resource_page_script_media_errors': d['errors'], 'warnings': d['warnings'],
        'sha_unchanged': d['sha_unchanged'] and audits[b]['sha_unchanged']
    }

# Team visual coverage is accepted only from completed reports containing the exact assignments.
main_path = 'books/gaozhong-wuli/review/volume1-final/preflight19/main-cc-visual.json'
technical_candidates = [p for p in (ROOT / 'books/gaozhong-wuli/review').rglob('*.json') if 'cc-visual' in p.name and p.name != 'main-cc-visual.json']
reports = {'main': (main_path, read(main_path))}
def report_images(report):
    values = report.get('images', report.get('inspected_images', report.get('sheets', report.get('viewed', []))))
    return [v['path'] if isinstance(v, dict) else v for v in values]
for p in technical_candidates:
    r = json.loads(p.read_text())
    images = report_images(r)
    if set(assign['technical_reviewer']).issubset(set(images)):
        reports['technical_reviewer'] = (str(p.relative_to(ROOT)), r)
        break
assert 'technical_reviewer' in reports, 'Wait for completed technical 32-image report'
for role, (_, report) in reports.items():
    assert not report.get('blocking_findings', [])
    assert not report.get('blocking', False)
    assert report['decision'].startswith('passed_in_')
    assert set(assign[role]).issubset(set(report_images(report)))
coverage = set(scope['assigned32'])
for role in reports:
    coverage.update(assign[role])
assert coverage == set(all_audio)
assert integrity['pass'] and triage['pass'] and not triage['unexplained']
assert not static['failures'] and all(not d['failures'] for d in audits.values())
verdict = {
    'schema': 'ch19-independent-final-verdict-v1', 'chapter': 'ch19', 'title': '必修一4.6 超重和失重',
    'reviewer': 'content_reviewer', 'completed_at': datetime.datetime.now().astimezone().isoformat(),
    'status': 'pass', 'open_P1_P2': [],
    'authorization': {'freeze': 'books/gaozhong-wuli/review/ch19/freeze.json', 'freeze_sha256': integrity['freeze_sha256'], 'note': '教材基线建立时未授权状态作为历史保留；本次课程实读与独审在main后续明确冻结授权后执行。'},
    'independence': {'textbook_first_baseline': 'textbook-baseline.json', 'textbook_baseline_sha256': integrity['textbook_baseline_sha256'], 'textbook_pages_read': ['0105/书101', '0106/书102', '0107/书103', '0108/书104'], 'boundary_only_page': '0109章末复习', 'course_source_and_plan_read': ['site/gaozhong-wuli/ch19/index.html', 'site/gaozhong-wuli/ch19/audio/zh/timings.js', 'content/gaozhong-wuli/ch19/narration.zh.json', 'books/gaozhong-wuli/chapters/ch19.md'], 'course_unchanged': True},
    'discovered_course': {'beats': 15, 'lecture_beats': 11, 'quick_checks': 2, 'practice_questions': 5, 'unique_mp3': 15, 'nominal_seconds': 294.696},
    'scientific_gates': gates,
    'independent_solutions': static['independent_solutions'],
    'tests': {'static_checks': len(static['checks']), 'static_raw_failures': len(static['failures']), 'browsers': summaries, 'total_geometry_samples': 332, 'total_question_traversals': 28, 'total_replays': 44, 'total_complete_playbacks': 52, 'total_layout_samples': 6289, 'total_nonended_live_samples': 6139, 'captured_targets': '490/490', 'all_unique_mp3_ffprobe_and_complete_ffmpeg_decode': '15/15', 'all_15_narration_cc_word_cache_and_mark_alignment': 'pass'},
    'media_scope': {'each_browser_1280x800': '全部15拍媒体从零完整实播', 'each_browser_1920x1080': '全部11讲授拍媒体从零完整实播', 'cc_layout': '两浏览器双尺寸全部11讲授拍；q1/q2/final1/finish全屏题卡或完成卡字幕为空为设计', 'rate': '1.5x', 'sampling': '约100ms轮询；首0.6s、cue+0.5s、mark+0.15s和尾dur−0.25s目标，非毫秒级实播保证'},
    'audio_assertion_triage': {'report': 'audio-assertion-triage.json', 'raw_failures_retained': 150, 'chromium': 57, 'firefox': 93, 'all_classified': True, 'unexplained': [], 'reason': '原断言错误要求媒体ended后的末态hold仍paused=false；150条逐条匹配均CC=true、P.playing=true、ended=true、paused=true、媒体到duration且无error。非ended活媒体样本均通过。原audio JSON保持完整，未把原始结果改称零失败。'},
    'visual_review': {'report': 'visual-inspection.json', 'overview_and_question_sheets': 30, 'personal_audio_sheets': len(scope['personal_audio_sheets']), 'personal_original_images_plus_detail': len(scope['originals']), 'team_audio_sheets': 96, 'team_total_unique_sheets': 126, 'team_roles': {'content_reviewer': {'assigned_count': 32, 'report': str(OUT.relative_to(ROOT) / 'visual-inspection.json')}, **{r: {'assigned_count': 32, 'report': p, 'report_sha256': sha(p)} for r, (p, _) in reports.items()}}, 'coverage': '三方按visual-assignments.json实际亲看全部96张实播拼图；未宣称content_reviewer个人看完96张。'},
    'integrity': integrity,
    'known_nonblocking': ['Chromium动态rel=expect href=#bar解析警告；Firefox无该警告，未产生页面/媒体/资源错误。', '共享CC按P.t+0.05预读，临近分段前可早显下一句；保持原cue/mark/MP3，无本课偏移。', 'free全拍为明确标注的静态受力示意与分段方程，完整电梯过程承担连续过程演示，未冒称自由落体后制动全程动画。'],
    'unmeasured_or_external': ['未人工实时听音。', '未穷尽每一帧或保证mark前后1ms真实媒体取样。', '未导出或复核MP4。', '本独审未新增跨书隔离、损坏storage、全题Enter键专项验证。题卡采用真实点击/输入与检查按钮。', '本独审未执行独立perf/still；技术审核的性能/静止段报告仅属外部证据，不计作本人实测。'],
    'scope': '只读终验；未改课程/旁白/音频/共享库/目录/制作证据，未登记课程，未宣称用户验收批准。'
}
write('verdict.json', verdict)
write('team-visual-coverage.json', {'pass': True, 'audio_sheet_count': 96, 'unique_total_sheet_count': 126, 'assignments': assign, 'reports': {r: p for r, (p, _) in reports.items()}, 'content_report': str(OUT.relative_to(ROOT) / 'visual-inspection.json'), 'uncovered': sorted(set(all_audio) - coverage)})
report = '''ch19 必修一4.6《超重和失重》独立终验通过，开放P1/P2为零。

教材先行基线及W01—W11全部通过。双浏览器共332几何样本、28次七题实答、44次确定性重播；15个独立MP3完整解码，52段从零实播，6289布局样本和490/490目标覆盖。每浏览器1280尺寸播完全部15媒体，1920尺寸播完11讲授媒体。

音频原始150条失败完整保留，均为ended后hold阶段“paused必须false”的错误断言，逐条归因通过，无未解释项；6139个非ended活媒体样本通过。30张物理/题卡拼图由本人亲看，96张实播拼图由content/main/technical三方实际全覆盖。本人实看55张实播拼图及所列关键原图。

最终6699项有效保护清单无漂移，三核心冻结SHA一致。未人工听音、穷尽每帧或导出MP4；free是明示静态受力图和分段方程。完整范围、原始结果、已知警告与未测边界见verdict.json；未自行登记或宣称用户批准。
'''
(OUT / 'report.md').write_text(report)
print(json.dumps({'status': verdict['status'], 'open_P1_P2': [], 'team_audio_covered': len(coverage), 'personal_audio_seen': len(scope['personal_audio_sheets']), 'integrity': integrity['pass']}, ensure_ascii=False))
