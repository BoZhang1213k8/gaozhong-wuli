"""Read actual raw/processed CSVs and fit reports; compare methods/analytic coefficients. No product or fitter execution."""
from pathlib import Path
from decimal import Decimal,localcontext
import csv,hashlib,io,json,sys

def table(p):return list(csv.reader(io.StringIO(p.read_text(encoding='utf-8-sig'))))
def main(raw,numpy,template,out):
 assert not out.exists();data=raw.read_bytes();rows=table(raw)
 assert len(rows)==13 and all(len(r)==39 for r in rows)
 n=json.loads((numpy/'fits.json').read_text());t=json.loads((template/'fits.json').read_text());sha=hashlib.sha256(data).hexdigest()
 assert n['source_sha256']==t['source_sha256']==sha
 for p in [numpy/'processed.csv',template/'processed.csv']:
  processed=table(p);assert len(processed)==13 and all(len(r)==40 for r in processed)and[r[:39]for r in processed]==rows
  assert processed[0][-1]=='fit_residual'
 with localcontext()as ctx:
  ctx.prec=50
  for core,k,b in [('A',Decimal(11)/15,Decimal(1)/75),('B',Decimal(1)/2000,Decimal(1))]:
   a=n['fits'][core];z=t['fits'][core]
   assert a['attempt_ids']==z['attempt_ids']and len(a['attempt_ids'])==len(set(a['attempt_ids']))==6
   assert a['points']==z['points']==6 and a['unique_x']==z['unique_x']==5
   assert a['free_intercept']is True and z['free_intercept']is True
   assert a['y']==z['y']=='1/q'and a['y_unit']==z['y_unit']==a['intercept_unit']==z['intercept_unit']==a['residual_unit']==z['residual_unit']=='1'
   for f in [a,z]:
    assert abs(Decimal(str(f['slope']))-k)<Decimal('1e-10') and abs(Decimal(str(f['intercept']))-b)<Decimal('1e-10')
    assert len(f['residuals'])==6 and max(abs(Decimal(str(v)))for v in f['residuals'])<Decimal('1e-10')
   assert a['x_unit']==('V'if core=='A'else'ohm')and z['x_unit']==('V'if core=='A'else'Ω')
 assert raw.read_bytes()==data
 report={'source_sha256':sha,'methods':['NumPy lstsq with constant column','stdlib Decimal centered least squares'],'free_intercept':True,'source_cells_retained_each':468,'processed_columns_each':40,'points_per_core':6,'unique_x_per_core':5,'source_attempt_ids_preserved':True,'analytic_slope_intercept':{'A':['11/15 V^-1','1/75 dimensionless'],'B':['1/2000 ohm^-1','1 dimensionless']},'model_data_not_instrument_measurement':True,'scope':__doc__}
 out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False))
if __name__=='__main__':main(*map(Path,sys.argv[1:]))
