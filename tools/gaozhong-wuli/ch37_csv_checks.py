"""Validate actual 21-dot CSV downloads; independent Fraction checks are separate."""
import math

EST = ['v_est_m_s','v_ref_est_m_s','gh_J_kg','delta_K_est_J_kg','naive_K_est_J_kg','residual_J_kg','naive_residual_J_kg']
def close(actual, expected):
    assert math.isfinite(actual) and abs(actual-expected)<=max(1e-8,.01*abs(expected)), (actual,expected)

def expected(mode,value,i):
    d=value/1000 if mode=='origin' else .1
    period=.02 if mode=='origin' else value/1000
    t=i/50; p=5*(d+t)**2; speed=10*(d+t)
    out={'control_value':value,'dot_index':i,'t_s':t,'raw_position_m':p,'true_period_s':.02,'assumed_period_s':period,'delay_s':d,'truth_m_kg':.2,'truth_g_m_s2':10,'truth_observation_T_s':.4,'truth_speed_m_s':speed,'truth_K_J':.1*speed**2,'truth_Ep_J':2*(3-p),'truth_E_J':6,'truth_deltaK_record_J':.1*speed**2-10*d*d,'truth_WG_record_J':2*(p-5*d*d)}
    if 1<=i<=19:
        va=10*(d+.02)*(.02/period);v=speed*(.02/period);gh=10*(p-5*(d+.02)**2);dk=.5*(v*v-va*va);naive=.5*v*v
        out.update(dict(zip(EST,[v,va,gh,dk,naive,gh-dk,gh-naive])))
        out['available_at_s']=(i+1)/50
    return out

def validate(rows,mode,values):
    assert rows and all(None not in r and None not in r.values() for r in rows)
    groups={}; comparisons=0
    for row in rows:
        assert row['mode']==mode and len(row)==37, len(row)
        groups.setdefault(row['trial'],[]).append(row)
    assert len(groups)==len(values),(len(groups),values)
    for trial,value in zip(groups.values(),values):
        assert len(trial)==21
        assert [float(r['t_s'])for r in trial]==[i/50 for i in range(21)]
        for i,row in enumerate(trial):
            for col,e in expected(mode,value,i).items(): close(float(row[col]),e);comparisons+=1
            assert row['raw_valid']=='true'
            assert row['summary_policy']=='latest-session-summary; not contemporaneous per acquisition'
            if i in [0,20]:
                assert row['analysis_valid']=='false' and row['analysis_reason']=='needs-neighbours'
                assert all(row[k]==''for k in EST+['available_at_s'])
            else:
                assert row['analysis_valid']=='true' and row['analysis_reason']=='ok'
                assert float(row['available_at_s'])>float(row['t_s'])
                close(float(row['gh_J_kg'])-float(row['delta_K_est_J_kg']),float(row['residual_J_kg']))
    if mode=='clock':
        trials=list(groups.values())
        for trial in trials[1:]:
            assert [(r['t_s'],r['raw_position_m'])for r in trial]==[(r['t_s'],r['raw_position_m'])for r in trials[0]]
    return {'mode':mode,'rows':len(rows),'columns':37,'trials':len(groups),'raw_dots_per_trial':21,'analyzable_per_trial':19,'scalar_comparisons':comparisons,'passed':True}
