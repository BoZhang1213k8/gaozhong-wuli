"""Check actual browser downloads; SI/event contract, not an independent physics oracle."""
import math

def near(value, expected, scale=1):
    value = float(value)
    assert abs(value-expected) <= 1e-11*max(abs(expected),scale), (value,expected)

def validate(rows, mode):
    assert rows and all(row['mode']==mode for row in rows)
    assert all(len(row) in [52,58] and None not in row for row in rows)
    groups={}
    for row in rows: groups.setdefault(row['trial'],[]).append(row)
    valid=0
    for trial, data in groups.items():
        first,last=data[0],data[-1]
        beta=float(first['control_value']);c=299792458.;tau0=2e-9;L0=1.
        assert beta==float(first['beta_v_over_c'])
        for row in data:
            near(row['c_m_s'],c);near(row['initial_tau0_s'],tau0,1e-9)
            near(row['initial_clock_H_m'],c*tau0/2)
            near(row['initial_ruler_L0_m'],L0);near(row['initial_ruler_H0_m'],.3)
            near(row['fixed_ruler_window_s'],2e-9,1e-9)
            near(row['tolerance'],.01)
            assert row['control_value']==first['control_value'] and row['valid']==first['valid']
        if beta==1:
            assert len(data)==1 and first['valid']=='0'
            assert first['event_identity']=='invalid-rest-frame'
            empty=['initial_S_t_s','initial_S_x_m','initial_S_y_m','v_m_s','gamma','observation_end_s','clock_period_s','epsilon','t_s','x_m','y_m','vx_m_s','vy_m_s','speed_m_s','tau_s','L_m','rear_S_t_s','rear_S_x_m','front_S_t_s','front_S_x_m','rear_Sprime_t_s','rear_Sprime_x_m','front_Sprime_t_s','front_Sprime_x_m','delta_tprime_front_minus_rear_s','bad_A_S_t_s','bad_A_S_x_m','bad_B_S_t_s','bad_B_S_x_m','bad_A_Sprime_t_s','bad_A_Sprime_x_m','bad_B_Sprime_t_s','bad_B_Sprime_x_m','bad_delta_t_S_s','bad_delta_x_S_m','vy_before_m_s','vy_after_m_s']
            assert all(first[k]=='' for k in empty),(trial,first)
            continue
        valid+=1
        assert len(data)==101 and first['valid']=='1'
        g=1/math.sqrt(1-beta*beta);v=beta*c;end=g*tau0 if mode=='clock' else 2e-9
        near(first['t_s'],0,1e-9);near(last['t_s'],end,1e-9)
        assert float(last['t_s'])==float(last['observation_end_s'])
        assert last['sample_kind']==('return' if mode=='clock' else 'window-end')
        for index,row in enumerate(data):
            t=float(row['t_s']);near(t,end*index/100,1e-9)
            near(row['v_m_s'],v,c);near(row['gamma'],g)
            near(row['epsilon'],1-1/g)
            near(row['initial_S_t_s'],0,1e-9);near(row['initial_S_x_m'],0);near(row['initial_S_y_m'],0)
            near(row['observation_end_s'],end,1e-9)
            near(row['x_m'],v*t);near(row['tau_s'],t/g,1e-9);near(row['vx_m_s'],v,c)
            if mode=='clock':
                near(row['clock_period_s'],end,1e-9);near(row['speed_m_s'],c,c)
                near(row['y_m'],c*min(t,end-t)/g)
                assert all(row[k]=='' for k in ['L_m','rear_S_t_s','rear_S_x_m','front_S_t_s','front_S_x_m','rear_Sprime_t_s','rear_Sprime_x_m','front_Sprime_t_s','front_Sprime_x_m','bad_delta_t_S_s','bad_delta_x_S_m'])
                if index==50:
                    assert row['event_identity']=='E1-upper' and row['vy_m_s']==''
                    near(row['vy_before_m_s'],c/g,c);near(row['vy_after_m_s'],-c/g,c)
                else:
                    near(row['vy_m_s'],(1 if index<50 else -1)*c/g,c)
                    assert row['vy_before_m_s']==row['vy_after_m_s']==''
            else:
                assert row['clock_period_s']==''
                near(row['y_m'],0);near(row['vy_m_s'],0,c);near(row['speed_m_s'],v,c)
                near(row['L_m'],L0/g);near(row['rear_S_t_s'],t,1e-9);near(row['front_S_t_s'],t,1e-9)
                near(row['rear_S_x_m'],v*t);near(row['front_S_x_m'],v*t+L0/g)
                near(row['rear_Sprime_t_s'],t/g,1e-9);near(row['front_Sprime_t_s'],t/g-beta*L0/c,1e-9)
                near(row['rear_Sprime_x_m'],0);near(row['front_Sprime_x_m'],L0)
                near(row['delta_tprime_front_minus_rear_s'],-beta*L0/c,1e-9)
                near(row['bad_A_S_t_s'],t,1e-9);near(row['bad_A_S_x_m'],v*t)
                near(row['bad_B_S_t_s'],t+g*beta*L0/c,1e-9);near(row['bad_B_S_x_m'],v*t+g*L0)
                near(row['bad_A_Sprime_t_s'],t/g,1e-9);near(row['bad_B_Sprime_t_s'],t/g,1e-9)
                near(row['bad_A_Sprime_x_m'],0);near(row['bad_B_Sprime_x_m'],L0)
                near(row['bad_delta_t_S_s'],g*beta*L0/c,1e-9);near(row['bad_delta_x_S_m'],g*L0)
                assert row['vy_before_m_s']==row['vy_after_m_s']==''
        if mode=='clock':assert first['event_identity']=='E0-lower' and last['event_identity']=='E2-lower'
    return {'mode':mode,'passed':True,'rows':len(rows),'trials':len(groups),'valid_trials':valid,'invalid_trials':len(groups)-valid,'columns':len(rows[0]),'scope':'Actual browser download contract only; independent event oracle is separate.'}
