"""Downloaded CSV checks; separate Fraction oracle supplies independent numerical review."""
import math


def close(actual, expected):
    assert math.isfinite(actual) and abs(actual-expected) <= 1e-9*max(1,abs(expected)), (actual,expected)


def expected(mode, control, t):
    v0 = control if mode == 'speed' else 2
    force = control if mode == 'force' else 0
    if mode == 'speed':
        tau = min(t,v0)
        x = v0*tau-tau*tau/2
        v = max(v0-t,0)
        f = -2 if t < v0 else 0
        a = f/2
        distance = x
        event_t = v0
        kind = 'first-stop'
    else:
        a = force/2
        event_t = -4/force if force < 0 else None
        v = 0 if t == event_t else 2+a*t
        x = 2*t+a*t*t/2
        f = 0
        distance = 2*(-4/force)-x if event_t is not None and t > event_t else x
        kind = 'turn' if event_t is not None and event_t < 4 else 'zero-speed'
    # Compute force work by displacement; not by subtracting K values.
    return dict(t=t,x=x,vx=v,speed=abs(v),ax=a,G_x=0,G_y=-20,N_x=0,N_y=20,
                F_pull_x=force,F_pull_y=0,f_x=f,f_y=0,Fnet_x=force+f,Fnet_y=0,
                K0=v0*v0,K=v*v,deltaK=v*v-v0*v0,Wpull=force*x,
                Wbrake=-2*x if mode=='speed' else 0,Wg=0,WN=0,
                Wnet=force*x+(-2*x if mode=='speed' else 0),distance=distance,
                event=kind if t==event_t else '',event_t=event_t)


# Filled with the actual, frozen export contract before the first browser run.
COLUMNS = {'t':'t_s','x':'x_m','vx':'vx_m_s','speed':'speed_m_s','ax':'ax_m_s2',
           'K0':'K0_J','K':'K_J','deltaK':'delta_K_J','Wpull':'W_pull_J','Wbrake':'W_brake_J',
           'Wg':'W_g_J','WN':'W_N_J','Wnet':'W_net_J','distance':'distance_m',
           'G_x':'G_x_N','G_y':'G_y_N','N_x':'N_x_N','N_y':'N_y_N',
           'F_pull_x':'F_pull_x_N','f_x':'f_x_N','f_y':'f_y_N','Fnet_x':'Fnet_x_N','Fnet_y':'Fnet_y_N'}


def validate(rows, mode, values):
    assert COLUMNS, 'actual export contract must be declared before validation'
    assert rows and all(None not in r and None not in r.values() for r in rows)
    groups = {}
    for row in rows:
        assert row['mode'] == mode and len(row)==41
        groups.setdefault(row['trial'], []).append(row)
    assert len(groups) == len(values)
    for group, value in zip(groups.values(),values):
        ts = [float(z[COLUMNS['t']]) for z in group]
        event_t = value if mode=='speed' else -4/value if value<0 else None
        scheduled = sorted(set([i/20 for i in range(81)]+([event_t] if event_t is not None and 0<=event_t<=4 else [])))
        assert ts == scheduled, (mode,value,ts,scheduled)
        for row,t in zip(group,ts):
            assert float(row['control_value'])==value and row['m_kg']=='2' and row['g_m_s2']=='10' and row['T_s']=='4'
            state = expected(mode,value,t)
            expected_kind = state['event'] or ('initial' if t==0 else 'final' if t==4 else 'uniform')
            assert row['sample_kind']==expected_kind, (mode,value,t,row['sample_kind'],expected_kind)
            for key,column in COLUMNS.items():
                close(float(row[column]),state[key])
    return {'mode':mode,'trials':len(groups),'rows':len(rows),'columns':len(rows[0])}
