"""Fit the browser's static measurement data; three free-intercept groups, never time-series fiction."""
import argparse,csv,hashlib,json,math,shutil
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from ch49_science import COLUMNS,CURVE_COLUMNS

def read(path,columns,n):
 with path.open(encoding='utf-8-sig',newline='')as f:r=list(csv.reader(f))
 assert r[0]==columns and len(r)==n+1 and all(len(row)==len(columns)for row in r)
 return r[1:]
def fit(x,y,expected,label,source_rows):
 x,y=np.array(x,dtype=float),np.array(y,dtype=float);dx=x-x.mean();dy=y-y.mean();k=float(np.dot(dx,dy)/np.dot(dx,dx));b=float(y.mean()-k*x.mean());res=y-(k*x+b)
 assert math.isfinite(k)and abs(k-expected)<=abs(expected)*1e-12,(label,k,expected)
 scale=max(abs(y));assert abs(b)<=scale*1e-12 and max(abs(res))<=scale*1e-12
 return dict(label=label,free_intercept=True,points=len(x),slope=k,intercept=b,expected_slope=expected,max_abs_residual=float(max(abs(res))),source_rows=source_rows,x=x.tolist(),y=y.tolist(),residuals=res.tolist())
def main(raw,preset,out):
 out.mkdir(exist_ok=False,parents=True);rows=read(raw,COLUMNS,12);ps=read(preset,CURVE_COLUMNS,3);d=[dict(zip(COLUMNS,r))for r in rows];p=[dict(zip(CURVE_COLUMNS,r))for r in ps]
 zero=[(i,s)for i,s in enumerate(d,1)if s['mode']=='zero'];assert len(zero)==6
 assert[d['setting']for d in d[:6]]==['outer','inner','outer','inner','outer','inner']
 fits=[fit([(float(s['d_corr_mm'])*.001)**2 for i,s in zero],[float(s['rho_corr_ohm_m'])for i,s in zero],15.7,'B rho-d^2 (slope ohm/m)',[i for i,s in zero]),fit([float(s['I_A_A'])for s in p],[float(s['U_V_V'])for s in p],100/11,'Preset U-I_A (apparent R / ohm)',[1,2,3]),fit([float(s['I_wire_A'])for s in p],[float(s['U_V_V'])for s in p],10,'Preset U-I_wire (corrected R / ohm)',[1,2,3])]
 residual={i:str(res)for i,res in zip(fits[0]['source_rows'],fits[0]['residuals'])}
 with(out/'processed-fit.csv').open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f,lineterminator='\r\n',quoting=csv.QUOTE_ALL);w.writerow(COLUMNS+['rho_d2_fit_residual_ohm_m']);w.writerows([row+[residual.get(i,'')]for i,row in enumerate(rows,1)])
 processed=read(out/'processed-fit.csv',COLUMNS+['rho_d2_fit_residual_ohm_m'],12);assert all(a==b[:29]for a,b in zip(rows,processed))
 shutil.copyfile(preset,out/'preset-original.csv')
 with(out/'selected-fit-points.csv').open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f);w.writerow(['group','source_data_row','x','y','fit_y','residual'])
  for j,s in enumerate(fits,1):
   for i,x,y,res in zip(s['source_rows'],s['x'],s['y'],s['residuals']):w.writerow([j,i,x,y,y-res,res])
 fig,axs=plt.subplots(1,3,figsize=(15,4.4));fig.suptitle('Ch49 deterministic simulated data, not apparatus measurements; three free-intercept fits')
 units=[('d_corr^2 / m^2','rho_corr / (ohm m)'),('I_A / A','U_V / V'),('I_wire / A','U_V / V')]
 for ax,s,(xl,yl)in zip(axs,fits,units):
  ax.scatter(s['x'],s['y'],s=35);xx=sorted(s['x']);ax.plot(xx,[s['slope']*x+s['intercept']for x in xx],c='tomato');ax.set_title(s['label'],fontsize=10);ax.set_xlabel(xl);ax.set_ylabel(yl);ax.grid(alpha=.3);ax.text(.03,.96,f"k={s['slope']:.10g}\nb={s['intercept']:.4g}",transform=ax.transAxes,va='top')
 fig.tight_layout();fig.savefig(out/'processed-fit.png',dpi=150);plt.close(fig)
 sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();report=dict(scope=__doc__,model_generated_not_apparatus_data=True,raw_sha256=sha(raw),preset_sha256=sha(preset),processed_rows=12,processed_columns=30,original_cells_retained=348,fits=fits)
 (out/'processed-fit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('three free-intercept fits; raw 348 cells retained; processed 12x30')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('raw',type=Path);p.add_argument('preset',type=Path);p.add_argument('out',type=Path);a=p.parse_args();main(a.raw,a.preset,a.out)
