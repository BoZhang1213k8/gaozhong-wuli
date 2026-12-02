"""Fit real downloaded ch48 CSV, free intercepts; retain all parsed raw cells, repeats and nulls. Model data, not apparatus observations."""
from pathlib import Path
import csv,json,hashlib,sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from ch48_science import COLUMNS
EXTRA=['Q_t_fit_residual_C','I_parameter_fit_residual_A','R_inverse_section_fit_residual_ohm']
def run(source,out):
 source=Path(source);out=Path(out);out.mkdir(exist_ok=False)
 with source.open(encoding='utf-8-sig',newline='')as f:rows=list(csv.reader(f))
 assert rows[0]==COLUMNS and len(rows)==1213 and all(len(r)==31 for r in rows)
 cells=rows[1:];records=[dict(zip(COLUMNS,r))for r in cells];groups={}
 for i,r in enumerate(records):groups.setdefault(r['trial_id'],[]).append(i)
 assert len(groups)==12
 residual=[['','','']for r in records];fits=[];plot=[]
 def fit(label,indices,xs,ys,expected_slope,unit,column,xlabel,ylabel):
  x=np.asarray(xs,dtype=float);y=np.asarray(ys,dtype=float);assert len(x)>=2 and np.ptp(x)>0
  # Centered unconstrained OLS avoids intercept cancellation; intercept is never forced to zero.
  slope=float(np.dot(x-x.mean(),y-y.mean())/np.dot(x-x.mean(),x-x.mean()));intercept=float(y.mean()-slope*x.mean());rr=y-(slope*x+intercept)
  assert (slope==0 if expected_slope==0 else abs(slope-expected_slope)<=abs(expected_slope)*1e-12),(label,slope,expected_slope)
  scale=float(max(np.max(np.abs(y)),1e-30));assert abs(intercept)<=scale*1e-12 and np.max(np.abs(rr))<=scale*1e-12,(label,intercept,rr)
  for i,r in zip(indices,rr):residual[i][column]=repr(float(r))
  fits.append(dict(label=label,points=len(x),free_intercept=True,slope=slope,expected_slope=expected_slope,slope_unit=unit,intercept=intercept,max_abs_residual=float(np.max(np.abs(rr))),selected_csv_data_rows=[i+1 for i in indices],excluded='none'if column!=2 else'open-gap S=0 retained in raw/processed table; R undefined, excluded only from this fit'))
  plot.append((label,x,y,slope,intercept,xlabel,ylabel))
 for tid,ii in groups.items():
  assert len(ii)==101;r=records[ii[0]];expected=float(r['I_A'])
  fit(tid+' Q-t',ii,[float(records[i]['t_s'])for i in ii],[float(records[i]['Q_signed_C'])for i in ii],expected,'C/s = A',0,'t / s','Q / C')
 endpoints={m:[i for i,r in enumerate(records)if r['mode']==m and int(r['sample_index'])==100]for m in ['voltage','section']}
 a=endpoints['voltage'];b=endpoints['section'];positive=[i for i in b if float(records[i]['parameter_value'])>0]
 assert len(a)==len(b)==6 and len(positive)==5
 fit('A I-U (slope G=1/R)',a,[float(records[i]['U_V'])for i in a],[float(records[i]['I_A'])for i in a],.1,'A/V = S',1,'U / V','I / A')
 fit('B I-area',b,[float(records[i]['parameter_value'])for i in b],[float(records[i]['I_A'])for i in b],.6,'A/mm^2',1,'area / mm^2','I / A')
 fit('B R-inverse-area',positive,[1/float(records[i]['parameter_value'])for i in positive],[float(records[i]['R_material_ohm'])for i in positive],10,'ohm mm^2',2,'1/area / mm^-2','R / ohm')
 assert len(fits)==15
 processed=out/'processed-fit.csv'
 with processed.open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f,lineterminator='\r\n');w.writerow(COLUMNS+EXTRA);w.writerows(r+e for r,e in zip(cells,residual))
 with processed.open(encoding='utf-8-sig',newline='')as f:check=list(csv.reader(f))
 assert len(check)==1213 and check[0][:31]==rows[0]and all(a[:31]==b for a,b in zip(check[1:],cells))
 fig,axs=plt.subplots(5,3,figsize=(15,18),constrained_layout=True)
 for ax,(label,x,y,slope,intercept,xlabel,ylabel)in zip(axs.flat,plot):
  ax.scatter(x,y,s=10,label='raw model rows (repeats retained)');xx=np.array([x.min(),x.max()]);ax.plot(xx,slope*xx+intercept,color='#c8402f',lw=1,label='free-intercept OLS');ax.set(title=label,xlabel=xlabel,ylabel=ylabel);ax.grid(alpha=.25);ax.text(.02,.98,f'slope={slope:.8g}\nintercept={intercept:.3g}',va='top',transform=ax.transAxes,fontsize=8)
 fig.suptitle('Ch48 model-generated data (not apparatus measurements); 15 free-intercept fits',fontsize=13);fig.savefig(out/'processed-fit.png',dpi=150);plt.close(fig)
 report=dict(input=str(source.resolve()),input_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),raw_rows=1212,raw_columns=31,processed_columns=34,original_cells_retained=37572,repeat_trials_retained=True,null_rows_retained=True,model_generated_not_apparatus_data=True,fits=fits)
 (out/'processed-fit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in report.items()if k!='fits'},ensure_ascii=False))
if __name__=='__main__':run(sys.argv[1],sys.argv[2])
