"""Cross-check executed delivery template against actual raw download and independent main fit; no product API calls."""
import csv,hashlib,json,sys
from decimal import Decimal as D,localcontext
from pathlib import Path
from ch49_science import COLUMNS,CURVE_COLUMNS

def read(p):
 with p.open(encoding='utf-8-sig',newline='')as f:return list(csv.reader(f))
def main(raw,preset,mainout,templateout,out):
 r=read(raw);p=read(preset);q=read(templateout/'main-processed-30.csv');a=json.loads((mainout/'processed-fit.json').read_text());t=json.loads((templateout/'fit-results.json').read_text())
 assert r[0]==COLUMNS and p[0]==CURVE_COLUMNS and len(r)==13 and len(p)==4 and q[0]==COLUMNS+['rho_d2_fit_residual_ohm_m'];assert [x[:29]for x in q[1:]]==r[1:]and len(q)==13 and all(len(x)==30 for x in q)
 pq=read(templateout/'preset-processed.csv');assert pq[0]==CURVE_COLUMNS+['UV_IA_residual_V','UV_Iwire_residual_V']and len(pq)==4 and [x[:7]for x in pq[1:]]==p[1:]
 assert t['precision']==80 and t['preserved_original_cells']==348 and len(t['fits'])==3;assert t['source_sha256']==hashlib.sha256(raw.read_bytes()).hexdigest()and t['preset_source_sha256']==hashlib.sha256(preset.read_bytes()).hexdigest()
 expected=[D('15.7'),D(100)/D(11),D(10)];checks=[]
 with localcontext()as c:
  c.prec=80
  for i,(f,g)in enumerate(zip(t['fits'],a['fits'])):
   assert 'free intercept'in f['method'];n=6 if i==0 else 3;assert all(len(f[k])==n for k in ['ids','x','y','residuals','fitted']);xs=list(map(D,f['x']));ys=list(map(D,f['y']));res=list(map(D,f['residuals']));pred=list(map(D,f['fitted']));k,b=D(f['slope']),D(f['intercept']);target=expected[i];scale=max(map(abs,ys));assert abs(k-target)<=abs(target)*D('1e-12')and abs(b)<=scale*D('1e-12')and max(map(abs,res))<=scale*D('1e-12')
   assert f['x_unit']==('m^2'if i==0 else'A')and f['y_unit']==('ohm*m'if i==0 else'V')and f['slope_unit']==('ohm/m'if i==0 else'ohm')
   for x,y,z,e in zip(xs,ys,pred,res):assert abs(z-(k*x+b))<=scale*D('1e-70')and abs(e-(y-z))<=scale*D('1e-70')
   assert abs(k-D(str(g['slope'])))<=abs(k)*D('1e-12');checks.append(dict(group=i+1,points=n,slope=str(k),intercept=str(b),max_abs_residual=str(max(map(abs,res))),free_intercept=True,units_checked=True))
  for i,row in enumerate(q[1:]):
   if i<6:assert row[-1]==''
   else:assert D(row[-1])==D(t['fits'][0]['residuals'][i-6])
 result=dict(passed=True,raw_rows=12,raw_columns=29,processed_rows=12,processed_columns=30,original_cells_retained=348,preset_original_cells_retained=21,template_fits=checks,scope=__doc__)
 assert not out.exists();out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print('actual348 cells retained; executed Decimal80 template three fits verified')
if __name__=='__main__':main(*map(Path,sys.argv[1:]))
