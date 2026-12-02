"""Checks actual downloaded model CSV; independent Fraction oracle is separately reported."""
import math

def close(a,b):
    assert math.isfinite(a) and abs(a-b)<=max(1e-8,.01*abs(b)),(a,b)

def expected(mode,value,t):
    F=value if mode=='force' else 16;v0=2 if mode=='force' else value;a=(12-F)/2
    zero=-v0/a if a and -v0/a>=0 else None
    v=v0 if t==0 else 0 if t==zero else a*(t-zero) if a and zero is not None and zero!=0 else v0+a*t;s=t*(v0+a*t/2);h=12-.6*s;k=v*v;ep=20*h
    return dict(t=t,s=s,x=.8*s,h=h,v_s=v,speed=abs(v),a_s=a,vx=.8*v,vy=-.6*v,ax=.8*a,ay=-.6*a,K0=v0*v0,Ep0=240,E0=240+v0*v0,K=k,Ep=ep,E=k+ep,deltaK=k-v0*v0,deltaE=k+ep-240-v0*v0,WG=12*s,WN=0,WF=-F*s,Wnet=(12-F)*s,G_x=0,G_y=-20,N_x=9.6,N_y=12.8,F_pull_x=-.8*F,F_pull_y=.6*F,Fnet_x=.8*(12-F),Fnet_y=-.6*(12-F))
COLUMNS=dict(t='t_s',s='s_m',x='x_m',h='h_m',v_s='v_s_m_s',speed='speed_m_s',a_s='a_s_m_s2',vx='vx_m_s',vy='vy_m_s',ax='ax_m_s2',ay='ay_m_s2',K0='K0_J',Ep0='Ep0_J',E0='E0_J',K='K_J',Ep='Ep_J',E='E_J',deltaK='delta_K_J',deltaE='delta_E_J',WG='W_G_J',WN='W_N_J',WF='W_F_J',Wnet='W_net_J',G_x='G_x_N',G_y='G_y_N',N_x='N_x_N',N_y='N_y_N',F_pull_x='F_pull_x_N',F_pull_y='F_pull_y_N',Fnet_x='Fnet_x_N',Fnet_y='Fnet_y_N')
def validate(rows,mode,values):
    assert rows and all(None not in r and None not in r.values()for r in rows)
    groups={};comparisons=0
    for row in rows:
        assert row['mode']==mode and len(row)==50,len(row)
        groups.setdefault(row['trial'],[]).append(row)
    assert len(groups)==len(values)
    for rows,value in zip(groups.values(),values):
        ts=[float(r['t_s'])for r in rows];assert ts==sorted(set(ts)) and ts[0]==0 and ts[-1]==2
        assert all(t in ts for t in [i/40 for i in range(81)])
        F=value if mode=='force' else 16;v0=2 if mode=='force' else value;a=(12-F)/2
        z=-v0/a if a and -v0/a>=0 else None;rt=-2*v0/a if a and -2*v0/a>0 else None
        events={0:['initial'],2:['final']}
        if z is not None and 0<=z<=2:events.setdefault(z,[]).append('turn' if 0<z<2 else 'zero-speed')
        if rt is not None and 0<=rt<=2:events.setdefault(rt,[]).append('return')
        assert len(ts)==len(set([i/40 for i in range(81)]+list(events)))
        for row in rows:
            close(float(row['control_value']),value);close(float(row['m_kg']),2);close(float(row['g_m_s2']),10);close(float(row['T_s']),2)
            t=float(row['t_s']);e=expected(mode,value,t)
            for key,col in COLUMNS.items():close(float(row[col]),e[key]);comparisons+=1
            assert row['sample_kind']==('+'.join(events[t])if t in events else 'uniform'),row
            close(float(row['W_G_J'])+float(row['W_F_J'])+float(row['W_N_J']),float(row['delta_K_J']))
            close(float(row['delta_E_J']),float(row['W_F_J']))
    return {'mode':mode,'rows':sum(len(r)for r in groups.values()),'columns':len(next(iter(groups.values()))[0]),'trials':len(groups),'scalar_comparisons':comparisons,'passed':True}
