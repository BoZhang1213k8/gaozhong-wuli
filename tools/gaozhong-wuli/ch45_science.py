"""Main rational static-endpoint oracle. No product execution; model values are not apparatus measurements."""
from fractions import Fraction as F
import math
D_VALUES=[k/2000 for k in range(4,21)]
MODES=('connected','isolated')
NULL_FIELDS=('t_s','x_m','y_m','vx_m_per_s','vy_m_per_s','ax_m_per_s2','ay_m_per_s2','K_J','current_A')
EPS=F(885,10**14);S=F(1,50);D0=F(1,250);U0=F(200)
C0=EPS*S/D0;Q0=C0*U0;EN0=C0*U0**2/2;FORCE0=EPS*S*(U0/D0)**2/2
SCALES={'C_F':C0,'C0_F':C0,'Q_C':Q0,'Q_positive_C':Q0,'Q_negative_C':Q0,'Q0_C':Q0,'field_energy_J':EN0,'field_energy0_J':EN0,'delta_energy_J':EN0,'W_source_J':EN0,'W_external_J':EN0,'plate_attraction_N':FORCE0,'F_left_x_N':FORCE0,'F_right_x_N':FORCE0,'epsilon0_F_per_m':EPS}
def expected(mode,value):
    assert mode in MODES and value in D_VALUES
    d=F(round(value*2000),2000);c=EPS*S/d
    q=c*U0 if mode=='connected' else Q0
    u=U0 if mode=='connected' else q/c
    e=u/d;energy=q*u/2;force=EPS*S*e**2/2
    delta=energy-EN0;source=U0*(q-Q0) if mode=='connected'else F(0)
    fields=dict(mode=mode,d_m=d,S_m2=S,epsilon0_F_per_m=EPS,epsilon_r=F(1),d0_m=D0,U0_V=U0,C0_F=C0,Q0_C=Q0,C_F=c,Q_C=q,Q_positive_C=q,Q_negative_C=-q,Q_net_C=F(0),U_V=u,Ex_N_per_C=e,phi_left_V=u,phi_right_V=F(0),field_energy_J=energy,field_energy0_J=EN0,delta_energy_J=delta,W_source_J=source,W_external_J=delta-source,plate_attraction_N=force,F_left_x_N=force,F_right_x_N=-force,plate_left_x_m=F(0),plate_right_x_m=d)
    fields.update(inverse_d_per_m=1/d,C_over_C0=c/C0,Q_over_Q0=q/Q0,U_over_U0=u/U0,Ex_over_E0=e/(U0/D0),field_energy_over_energy0=energy/EN0)
    return {k:float(v) if isinstance(v,F) else v for k,v in fields.items()}
def close(actual,want,scale=None):
    assert type(actual)in (int,float) and math.isfinite(actual),(actual,want)
    assert abs(actual-want)<=max(1e-14,abs(want)*1e-12),(actual,want,'strictSI')
    assert abs(actual-want)<=max(1e-8,abs(want)*.01),(actual,want,'historicalC3')
    if want==0:assert actual==0,(actual,want,'exact-zero')
    else:assert (actual>0)==(want>0),(actual,want,'sign')
    if scale is not None:
        unit=float(scale);assert abs(actual/unit-want/unit)<=max(1e-14,abs(want/unit)*1e-12),(actual,want,unit,'normalized')
def verify(actual,mode,value,include_null=False):
    want=expected(mode,value);counts=dict(strictSI=0,historicalC3=0,normalized=0,exact_zero=0,nulls=0)
    for k,w in want.items():
        if k in ('plate_left_x_m','plate_right_x_m') and not include_null:continue
        a=actual[k]
        if isinstance(w,str):assert a==w;continue
        close(a,w,SCALES.get(k));counts['strictSI']+=1;counts['historicalC3']+=1
        if k in SCALES:counts['normalized']+=1
        if w==0:counts['exact_zero']+=1
    if include_null:
        for k in NULL_FIELDS:assert actual[k] is None;counts['nulls']+=1
    return counts
