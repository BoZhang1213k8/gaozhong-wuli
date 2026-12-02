"""NumPy free-intercept processing for an actual ch52 download; never imports the product."""
from pathlib import Path
import argparse,csv,hashlib,io,json,shutil,math
import numpy as np
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt
from ch52_csv_validation import FIELDS,SEQUENCES

def process(source, output):
    raw=source.read_bytes();reader=csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    if reader.fieldnames!=FIELDS:raise ValueError('Expected exact 33-column ch52 main CSV')
    rows=list(reader)
    if len(rows)!=492 or any(None in r or any(v is None for v in r.values()) for r in rows):raise ValueError('Expected 492 complete original samples')
    groups={}
    for i,row in enumerate(rows,2):groups.setdefault(row['attempt_id'],[]).append((i,row))
    if len(groups)!=12 or len({r['run_id']for r in rows})!=1:raise ValueError('Require 12 trials from one run')
    ends=[]
    for i,(identity,pairs)in enumerate(groups.items()):
        core='A'if i<6 else'B';slot=i%6+1;T=5 if core=='A'else SEQUENCES[core][slot-1]
        if len(pairs)!=T*10+1:raise ValueError('Missing scientific sample')
        for j,(_,row)in enumerate(pairs):
            scientific_t=float(row['t_s'])
            if not math.isfinite(scientific_t) or not 0<=scientific_t<=T:raise ValueError('Nonfinite or out-of-window t_s')
            if row['scope']!='core.'+core or row['completed_slot']!=str(slot)or row['record_state']!='complete' or abs(scientific_t-j/10)>1e-12:raise ValueError('Invalid sampling/trial sequence')
        if float(pairs[-1][1]['t_s'])!=T:raise ValueError('No actual terminal sample')
        ends.append(pairs[-1])
    fits={};derived=[];fig,axes=plt.subplots(2,2,figsize=(12,8),constrained_layout=True)
    for col,core in enumerate(['A','B']):
        picked=ends[col*6:col*6+6];x=np.array([float(r['G_S']if core=='A'else r['T_s'])for _,r in picked])
        y=np.array([float(r['Q_J'])if core=='A'else float(r['W_J'])-float(r['Q_J'])for _,r in picked])
        if not np.all(np.isfinite(x)) or not np.all(np.isfinite(y)):raise ValueError('Nonfinite fit endpoints')
        coef,_,rank,_=np.linalg.lstsq(np.column_stack([x,np.ones(6)]),y,rcond=None)
        if rank!=2 or len(set(x.tolist()))!=5:raise ValueError('Require five distinct settings and all six records')
        slope,intercept=map(float,coef);res=y-(slope*x+intercept)
        fits[core]={'x':'G_S'if core=='A'else'T_s','y':'Q_J'if core=='A'else'W_J-Q_J','x_unit':'S'if core=='A'else's','y_unit':'J','slope':slope,'slope_unit':'J·Ω'if core=='A'else'W','intercept':intercept,'intercept_unit':'J','free_intercept':True,'points':6,'distinct_x':5,'attempt_ids':[r['attempt_id']for _,r in picked],'x_values':x.tolist(),'y_values':y.tolist(),'residuals':res.tolist()}
        for (record,row),xx,yy,rr in zip(picked,x,y,res):
            derived.append({'source_sha256':hashlib.sha256(raw).hexdigest(),'source_csv_record':record,'attempt_id':row['attempt_id'],'scope':row['scope'],'completed_slot':row['completed_slot'],'x':repr(float(xx)),'y':repr(float(yy)),'fit_residual_J':repr(float(rr))})
        ax=axes[0,col];ax.scatter(x,y,label='All six endpoints (repeat kept)');xx=np.linspace(x.min(),x.max(),100)
        ax.plot(xx,slope*xx+intercept,color='#c8402f',label='Free intercept');ax.set_xlabel('G / S'if core=='A'else'T / s');ax.set_ylabel('Q / J'if core=='A'else'(W - Q) / J');ax.set_title('Core '+core+': deterministic model, not measurement');ax.grid(alpha=.2);ax.legend(fontsize=8)
        # Coincident trials keep distinct IDs and labels on opposite sides.
        for index,((_,row),px,py)in enumerate(zip(picked,x,y)):
            ax.annotate(row['completed_slot'],(px,py),xytext=(5,7)if index!=5 else(5,-13),textcoords='offset points',fontsize=9)
        ax=axes[1,col];ax.scatter(x,res);ax.axhline(0,color='#555',lw=1);ax.set_xlabel('G / S'if core=='A'else'T / s');ax.set_ylabel('Residual / J');ax.grid(alpha=.2)
    output.mkdir(parents=True,exist_ok=False);shutil.copyfile(source,output/'source-original.csv')
    with(output/'endpoints.csv').open('w',encoding='utf-8-sig',newline='')as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader();w.writerows([r for _,r in ends])
    with(output/'derived-and-residuals.csv').open('w',encoding='utf-8-sig',newline='')as f:
        w=csv.DictWriter(f,fieldnames=list(derived[0]));w.writeheader();w.writerows(derived)
    with(output/'endpoints.csv').open(encoding='utf-8-sig',newline='')as f:assert list(csv.DictReader(f))==[r for _,r in ends]
    assert(output/'source-original.csv').read_bytes()==raw and source.read_bytes()==raw
    fig.savefig(output/'fit-and-residual.png',dpi=160);plt.close(fig)
    report={'source_sha256':hashlib.sha256(raw).hexdigest(),'source_rows':492,'source_columns':33,'source_cells':16236,'original_byte_copy':True,'endpoint_original_cells_preserved':396,'independent_trials':12,'method':'numpy.linalg.lstsq, constant column, free intercept','numpy_version':np.__version__,'fits':fits,'not_measurement':True}
    (output/'fit-summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');return report
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',type=Path);p.add_argument('output',type=Path);a=p.parse_args();print(json.dumps(process(a.source,a.output),ensure_ascii=False))
