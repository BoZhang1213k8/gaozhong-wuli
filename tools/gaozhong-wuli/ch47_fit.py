"""Fit actual ch47 downloads. Free intercepts; deterministic model-generated data, not apparatus measurements. Original31 cells retained; only two residual columns added."""
import argparse,csv,hashlib,json
from collections import OrderedDict
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from ch47_csv_checks import validate
from ch47_science import COLUMNS

def main(raw,out):
 check=validate(raw);out.mkdir(parents=True,exist_ok=False);rows=list(csv.DictReader(raw.open(encoding='utf-8-sig',newline='')));groups=OrderedDict()
 for i,r in enumerate(rows):groups.setdefault(r['trial_id'],[]).append(i)
 residuals=[['','']for _ in rows];fits=[];fig,axs=plt.subplots(3,1,figsize=(12,12),layout='constrained');fig.suptitle('Model-generated data; free intercepts; not apparatus measurements')
 def fit(label,x,y,slope,indices,kind):
  xx=np.asarray(x,float);yy=np.asarray(y,float);m,b=np.linalg.lstsq(np.column_stack((xx,np.ones(len(xx)))),yy,rcond=None)[0];rr=yy-(m*xx+b);tol=max(1,abs(slope))*1e-9;assert abs(m-slope)<tol,(label,m,slope);assert abs(b)<1e-7,(label,b)
  item=dict(name=label,points=len(xx),slope=float(m),expected_slope=slope,intercept=float(b),expected_intercept=0,free_intercept=True,max_absolute_residual=float(np.max(np.abs(rr))),raw_row_indices=indices,selection=kind);fits.append(item);return m,b,rr
 capacity=0;section=[]
 for trial,indices in groups.items():
  first=rows[indices[0]];value=float(first['parameter_value'])
  if first['mode']=='capacity':
   capacity+=1;cut=float(first['t_cutoff_s'])if first['t_cutoff_s']else None;selected=[i for i in indices if cut is None or float(rows[i]['t_s'])<=cut];x=[float(rows[i]['t_s'])for i in selected];y=[float(rows[i]['Q_passed_C'])for i in selected];m,b,rr=fit(f'A trial{capacity}: Q-t, Icmd={value}A',x,y,value,selected,'no-load or active branch including continuous Q at cutoff; post-cutoff plateau excluded, never dropped from raw/processed');fits[-1]['post_cutoff_excluded_rows']=[i for i in indices if i not in selected]
   for i,r in zip(selected,rr):residuals[i][0]=format(float(r),'.17g')
   axs[0].plot([float(rows[i]['t_s'])for i in indices],[float(rows[i]['Q_passed_C'])for i in indices],label=f'#{capacity}, Icmd={value:g} A');axs[0].plot(x,m*np.asarray(x)+b,'--',linewidth=.8)
  else:section.append((value,indices[-1],indices))
 assert capacity==6 and len(section)==6
 values=[v for v,_,_ in section];endpoint=[i for _,i,_ in section]
 mi,bi,ri=fit('B I-S',[v for v in values],[float(rows[i]['I_A'])for i in endpoint],1,endpoint,'six complete trials including zero-section macro I=0; microscopic values undefined; repeated S=1 retained')
 mq,bq,rq=fit('B Qend-S',[v for v in values],[float(rows[i]['Q_passed_C'])for i in endpoint],20,endpoint,'six endpoints at20s including open gap macro Q=0; repeated S=1 retained')
 for (value,end,indices),qres in zip(section,rq):
  residuals[end][0]=format(float(qres),'.17g')
  for i in indices:residuals[i][1]=format(float(float(rows[i]['I_A'])-(mi*value+bi)),'.17g')
 for ax,key,m,b,label in [(axs[1],'I_A',mi,bi,'I / A'),(axs[2],'Q_passed_C',mq,bq,'Q at20s / C')]:
  ax.scatter(values,[float(rows[i][key])for i in endpoint]);grid=np.linspace(0,4,50);ax.plot(grid,m*grid+b);ax.set_xlabel('S / mm^2');ax.set_ylabel(label);ax.grid(alpha=.25)
 axs[0].set_xlabel('t / s');axs[0].set_ylabel('Q passed / C');axs[0].set_title('A: six trials retained; plateaus shown but excluded from active-branch fits');axs[0].legend(fontsize=8);axs[0].grid(alpha=.25);axs[1].set_title('B: zero section is open gap, not stationary electrons; repeated S retained')
 processed=out/'processed-fit.csv'
 with processed.open('w',encoding='utf-8-sig',newline='')as f:
  writer=csv.writer(f,lineterminator='\r\n');writer.writerow(COLUMNS+['fit_Q_residual_C','fit_I_residual_A']);writer.writerows([[r[k]for k in COLUMNS]+rr for r,rr in zip(rows,residuals)])
 back=list(csv.reader(processed.open(encoding='utf-8-sig',newline='')));original=list(csv.reader(raw.open(encoding='utf-8-sig',newline='')));assert [r[:31]for r in back]==original;assert len(back)-1==1212 and all(len(r)==33 for r in back);assert len(fits)==8
 result=dict(passed=True,raw_sha256=hashlib.sha256(raw.read_bytes()).hexdigest(),raw_rows=1212,raw_columns=31,processed_rows=1212,processed_columns=33,original_cells_unchanged=True,preserved_cells=1212*31,free_intercept=True,fit_groups=fits,model_generated_not_measured=True,scope=__doc__);(out/'processed-fit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');fig.savefig(out/'processed-fit.png',dpi=120);plt.close(fig);print('PASS actual1212x31 ->1212x33,37572 raw cells retained,8 free-intercept groups')
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('raw',type=Path);p.add_argument('out',type=Path);a=p.parse_args();main(a.raw,a.out)
