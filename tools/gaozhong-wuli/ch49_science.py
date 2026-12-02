"""Main pre-product Fraction reference for finite static measurement states; never imports/executes product."""
from fractions import Fraction as F
COLUMNS='record_id,mode,setting,topology,z_use_mm,E_V,Rs_ohm,RA_ohm,RV_ohm,L_m,d_raw_1_mm,d_raw_2_mm,d_raw_3_mm,z0_mm,d_corr_mm,U_V_V,I_A_A,U_wire_V,I_wire_A,I_V_A,R_app_ohm,R_corr_ohm,area_m2,rho_app_ohm_m,rho_corr_ohm_m,validity,reason,data_origin,scope'.split(',')
FIELDS=COLUMNS[1:26]
CURVE_COLUMNS='preset_id,U_V_V,I_A_A,RV_ohm,I_wire_A,data_origin,scope'.split(',')
SCOPE='finite-meter-resistivity; constant-temperature near-uniform circular wire; pi=3.14; simulated-not-apparatus'
CURVE_SCOPE='teacher-preset; not fixed-E=2V trials; simulated-not-apparatus'
VALUES={'topology':['outer','inner'],'zero':[0,.005,.01]}
SEQUENCES={'topology':['outer','inner','outer','inner','outer','inner'],'zero':[0,.005,.01,.005,0,.01]}
Q=lambda x:F(str(x))
def model(mode,setting):
 assert mode in VALUES and setting in VALUES[mode]
 topology=setting if mode=='topology'else'outer';z=Q('.01')if mode=='topology'else Q(setting)
 E,rs,ra,rv,rx,L=map(Q,[2,20,1,100,10,.5]);raw=Q('.410');d=raw-z;area=Q('3.14')*(d/1000)**2/4
 if topology=='outer':
  eq=rx*rv/(rx+rv);ia=E/(rs+ra+eq);uv=ia*eq;uw=uv;iw=uw/rx
 else:
  eq=(rx+ra)*rv/(rx+ra+rv);uv=E*eq/(rs+eq);ia=uv/(rx+ra);uw=uv-ia*ra;iw=ia
 iv=uv/rv;app=uv/ia
 vals=[mode,setting,topology,z,E,rs,ra,rv,L,raw,raw,raw,Q('.01'),d,uv,ia,uw,iw,iv,app,rx,area,app*area/L,rx*area/L,'valid_model_state']
 assert len(vals)==25
 return dict(zip(FIELDS,vals))
def curve():
 out=[]
 for i,(u,a)in enumerate([('.2','.022'),('.4','.044'),('.6','.066')],1):
  u,a=Q(u),Q(a);out.append(dict(zip(CURVE_COLUMNS,[f'preset-{i}',u,a,Q(100),a-u/100,'simulated',CURVE_SCOPE])))
 return out
if __name__=='__main__':
 from pathlib import Path
 import hashlib,json
 R=Path(__file__).resolve().parents[2];O=R/'books/gaozhong-wuli/review/ch49-interaction-pilot/main-math-reference-before-product.json'
 assert not O.exists()
 encode=lambda x:{'numerator':x.numerator,'denominator':x.denominator}if isinstance(x,F)else x
 states=[dict(mode=m,setting=v,reference={k:encode(x)for k,x in model(m,v).items()})for m in VALUES for v in VALUES[m]]
 out=dict(scope=__doc__,states=states,curve=[{k:encode(x)for k,x in s.items()}for s in curve()],CSV_columns=COLUMNS,model_fields=FIELDS,source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),product_executions=0)
 O.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print('five static models and three preset points saved; no product execution')
