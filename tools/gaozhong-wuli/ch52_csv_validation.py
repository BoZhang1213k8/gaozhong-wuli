"""Validate actual ch52 CSV downloads against independent rational equations; no product execution."""
import csv, hashlib, io, math
from fractions import Fraction as F

FIELDS = 'session_id,run_id,attempt_id,attempt_seq,scope,target_slot,completed_slot,prediction_id,prediction_choice,prediction_reason,setting_name,setting_value,setting_unit,condition_id,t_s,T_s,U_V,I_A,R_ohm,r_ohm,Pin_W,Pheat_W,Pmechanical_W,W_J,Q_J,Emechanical_J,eta,G_S,observed_effective_s,wall_elapsed_s,record_state,model_id,sample_index'.split(',')
SEQUENCES = {'A':[6,8,12,16,24,12], 'B':[1,2,3,4,5,3]}

def shield(text):
    return "'"+text if text.startswith(('\t','\r','\n')) or text.lstrip().startswith(('=','+','-','@')) else text

def near(value, expected):
    if expected is None:
        assert value == '', (value, 'expected empty/null'); return
    number=float(value); truth=float(expected)
    assert math.isfinite(number) and abs(number-truth)<=1e-9+abs(truth)*1e-12, (value,str(expected))

def validate_csv(path, predictions, trials, clock_semantics):
    assert clock_semantics in ("sample", "trial-final"), "Explicit CSV clock meaning required"
    by_id={t["attempt_id"]:t for t in trials if t["state"]=="complete"}
    assert len(by_id)==12
    raw=path.read_bytes()
    reader=csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    assert reader.fieldnames == FIELDS
    rows=list(reader); assert len(rows)==492
    assert all(None not in row and all(v is not None for v in row.values()) for row in rows)
    groups={}
    for row in rows: groups.setdefault(row['attempt_id'],[]).append(row)
    assert len(groups)==12
    endpoints=[]
    for i,(attempt_id,samples) in enumerate(groups.items()):
        core='A' if i<6 else 'B'; slot=i%6+1; setting=SEQUENCES[core][slot-1]
        T=F(5) if core=='A' else F(setting)
        R=F(setting) if core=='A' else None
        U=F(12); current=U/R if R else F(2)
        Pin=U*current; heat=Pin if R else current*current*2; mech=Pin-heat
        trial=by_id[attempt_id]
        assert trial['t_s']==trial['T_s']==float(T) and trial['observed_effective_s']>=max(4,float(T))
        assert math.isfinite(trial['wall_elapsed_s']) and math.isfinite(trial['observed_effective_s'])
        assert trial['observed_effective_s']<=trial['wall_elapsed_s']+.01
        assert len(samples)==len(trial['samples'])==int(T*10)+1
        previous_observed=previous_wall=-1
        assert samples[0]['completed_slot']==str(slot) and samples[-1]['completed_slot']==str(slot)
        for j,row in enumerate(samples):
            t=F(j,10)
            for key,truth in {'t_s':t,'T_s':T,'U_V':U,'I_A':current,'R_ohm':R,'r_ohm':None if R else F(2),
                              'Pin_W':Pin,'Pheat_W':heat,'Pmechanical_W':mech,'W_J':Pin*t,'Q_J':heat*t,
                              'Emechanical_J':mech*t,'eta':None if R else F(2,3),'G_S':1/R if R else None,
                              'setting_value':F(setting)}.items(): near(row[key],truth)
            assert row['scope']=='core.'+core and row['target_slot']==str(slot) and row['completed_slot']==str(slot)
            assert row['sample_index']==str(j) and row['record_state']=='complete'
            assert row['condition_id']=='ch52.conditions.v1:core.'+core and row['model_id']=='ch52.science.v1:core.'+core
            assert row['prediction_reason']==shield(predictions[core])
            assert row['setting_name']==('R_ohm' if core=='A' else 'T_s') and row['setting_unit']==('Ω' if core=='A' else 's')
            observed=float(row['observed_effective_s']);wall=float(row['wall_elapsed_s'])
            assert math.isfinite(observed) and math.isfinite(wall) and 0<=observed<=wall+.01
            assert observed>=previous_observed and wall>=previous_wall
            previous_observed,previous_wall=observed,wall
            timed=trial['samples'][j] if clock_semantics=='sample' else trial
            assert abs(observed-timed['observed_effective_s'])<=1e-9
            assert abs(wall-timed['wall_elapsed_s'])<=1e-9
            for key in ['session_id','run_id','attempt_seq','prediction_id','prediction_choice','prediction_reason']:
                assert row[key]==samples[0][key]
        endpoints.append({'core':core,'slot':slot,'attempt_id':attempt_id,'samples':len(samples),'T_s':float(T),
                          'Q_J':float(heat*T),'Emechanical_J':float(mech*T)})
    assert len({r['session_id'] for r in rows})==len({r['run_id'] for r in rows})==1
    return {'sha256':hashlib.sha256(raw).hexdigest(),'rows':492,'columns':33,'original_cells':16236,
            'independent_trials':12,'clock_semantics':clock_semantics,'clocks_crosschecked_to_native_download_context':True,'endpoints':endpoints,'scientific_t_not_observation_or_media_time':True,
            'tolerance':'absolute1e-9 + relative1e-12; timing only allows existing .01s clock tolerance',
            'scope':__doc__}
