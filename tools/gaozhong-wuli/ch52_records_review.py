"""Offline review of real ch52 CSV/JSON downloads and existing browser evidence; no product execution."""
from pathlib import Path
import hashlib,json,math,sys
from ch52_csv_validation import validate_csv,SEQUENCES
PRED={'A':'=1+1, "首次判断"\nR越大，公式里的R越大，所以一定更热。  ',
      'B':'\t@SUM(1,2), "首次判断"\n<b id="not-a-ch52-node">输入电能全是线圈热。</b>  '}
def main(folder,browser,output):
    if output.exists():raise ValueError('Do not overwrite prior evidence')
    records_path=folder/(browser+'-records.json');raw=folder/(browser+'-main.csv');data=json.loads(records_path.read_text());evidence=json.loads((folder/(browser+'-result.json')).read_text())
    assert data['schema_id']=='ch52.records.v1' and len(data['runs'])==1
    assert data['completed']is data['causalVerified']is data['completionVerified']is False
    run=data['runs'][0];assert run['run_id']==data['current_run_id']
    trials=[];ids=[]
    for core in ['A','B']:
        section=run['sections'][core];assert section['prediction']['first']['reason']==PRED[core]
        assert section['prediction']['first']['saved_effective_seconds']>=30
        assert all(section['gates'].values()) and len(section['gates'])==7
        assert section['paper']=={'received':True,'completed':False,'planned_minutes':10}
        complete=[t for t in section['trials']if t['state']=='complete'];incomplete=[t for t in section['trials']if t['state']=='incomplete']
        assert len(complete)==6 and len(incomplete)==1 and incomplete[0]['incomplete_reason']=='cancel' and incomplete[0]['completed_slot']is None
        assert [t['setting_value']for t in complete]==SEQUENCES[core]
        assert len({t['attempt_id']for t in section['trials']})==7
        assert complete[2]['model']==complete[5]['model'] and complete[2]['attempt_id']!=complete[5]['attempt_id']
        reconstructions=section['reconstructions'];assert all(r['accepted']and r['reason'].strip()for r in reconstructions)
        assert reconstructions[0]['reference_id']!=reconstructions[1]['reference_id']
        assert all(r['reference_id']in {t['attempt_id']for t in complete}for r in reconstructions)
        assert len(section['transfer']['attempts'])==5 and [a['accepted']for a in section['transfer']['attempts']]==[False]*4+[True]
        for trial in section['trials']:
            assert trial['reason']==PRED[core] and '_wall_start'not in trial
            previous_observed=previous_wall=-1
            for index,sample in enumerate(trial['samples']):
                observed=sample['observed_effective_s'];wall=sample['wall_elapsed_s']
                assert all(math.isfinite(v)for v in [observed,wall,sample['t_s']])
                assert sample['sample_index']==index and abs(sample['t_s']-index/10)<1e-12 and sample['model']['t_s']==sample['t_s']
                assert 0<=sample['t_s']<=observed<=wall+.01
                assert previous_observed<=observed<=trial['observed_effective_s'] and previous_wall<=wall<=trial['wall_elapsed_s']
                previous_observed,previous_wall=observed,wall
            trials.append(trial);ids.append(trial['attempt_id'])
    assert len(set(ids))==14 and data['attempt_seq']==14
    validation=validate_csv(raw,PRED,trials,'trial-final')
    assert raw.read_bytes()==(folder/(browser+'-main-after-teacher.csv')).read_bytes()
    before=evidence['reset_after_complete_run']['before'];after=evidence['reset_after_complete_run']['after']
    assert before['run_id']==run['run_id'] and after['history'][-1]['run_id']==run['run_id']
    assert after['attempt_seq']==14 and after['run_id']!=run['run_id']
    assert all(before['sections'][core]['trials']==run['sections'][core]['trials']for core in ['A','B'])
    assert data['teacher']['question_chain']=='\t@问题链, "原文"\n你固定了谁？哪两条原ID支持解释？  '
    assert len(data['score'])==7 and data['score']==before['score']
    boundary=run['boundary'];assert boundary['display_model']is None and len(boundary['attempts'])==6
    assert [a['accepted']for a in boundary['attempts']]==[False,True]*3
    assert [a['scope']for a in boundary['attempts']if a['accepted']]==['boundary.open','boundary.stalled','boundary.ideal_short']
    result={'browser':browser,'json_sha256':hashlib.sha256(records_path.read_bytes()).hexdigest(),'CSV':validation,'raw_reasons_and_question_chain_exact':True,'complete':12,'cancelled':2,'all_json_sample_clocks_finite_monotonic_crosschecked':True,'duplicate_conditions_distinct_ids_identical_models':True,'transfer_attempts':10,'boundary_attempts':6,'original_score_keys':7,'old_run_reset_archived':True,'scope':__doc__,'limitations':'Finite typed samples only; no claim to all strings, active reset/leave, OS hidden/blur or teaching effectiveness.'}
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main(Path(sys.argv[1]),sys.argv[2],Path(sys.argv[3]))
