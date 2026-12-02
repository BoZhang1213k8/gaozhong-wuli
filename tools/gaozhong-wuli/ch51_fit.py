"""NumPy processing for an actual 12-row ch51 main download.
Run with NumPy/Matplotlib available: ch51_fit.py CSV NEW_OUTPUT_DIR
No product import. Retains original CSV cell strings in a separate processed copy.
"""
from pathlib import Path
import argparse,csv,hashlib,json
import numpy as np
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt


def process(source,output):
    with source.open(encoding='utf-8-sig',newline='')as stream:
        reader=csv.DictReader(stream);fields=reader.fieldnames;rows=list(reader)
    if fields is None or len(fields)!=39 or len(set(fields))!=39 or len(rows)!=12:
        raise ValueError('Expected actual main CSV:39 columns,12 records')
    if any(None in row or any(v is None for v in row.values())for row in rows):
        raise ValueError('Malformed CSV')
    if len({r['attempt_id']for r in rows})!=12:raise ValueError('Repeated attempt ID')
    fits={};residuals={};fig,axes=plt.subplots(2,2,figsize=(12,8),constrained_layout=True)
    for col,(core,xkey,xunit)in enumerate([('A','F_V','V'),('B','Rx_truth_ohm','ohm')]):
        selected=[r for r in rows if r['scope']=='core.'+core]
        if len(selected)!=6 or [r['completed_slot']for r in selected]!=list('123456') or any(r['record_state']!='complete'for r in selected):
            raise ValueError('Require complete original six-slot sequence per core')
        x=np.array([float(r[xkey])for r in selected]);q=np.array([float(r['q'])for r in selected])
        if not np.all(np.isfinite(x))or not np.all(np.isfinite(q))or not np.all((q>0)&(q<=1)):
            raise ValueError('Invalid/open q cannot enter reciprocal fit')
        y=1/q;matrix=np.column_stack([x,np.ones(len(x))]);coeff,_,rank,_=np.linalg.lstsq(matrix,y,rcond=None)
        if rank!=2:raise ValueError('Need distinct settings for free intercept')
        k,b=coeff;res=y-(k*x+b)
        for row,v in zip(selected,res):residuals[row['attempt_id']]=repr(float(v))
        fits[core]={'x':xkey,'x_unit':xunit,'y':'1/q','y_unit':'1','slope':float(k),'slope_unit':xunit+'^-1',
                    'intercept':float(b),'intercept_unit':'1','residual_unit':'1','free_intercept':True,
                    'points':len(x),'unique_x':len(set(x.tolist())),'attempt_ids':[r['attempt_id']for r in selected],
                    'x_values':x.tolist(),'y_values':y.tolist(),'residuals':res.tolist()}
        ax=axes[0,col];ax.scatter(x,y,color='#2f6fd0',label='All6 records (repeat kept)');xx=np.linspace(x.min(),x.max(),100)
        ax.plot(xx,k*xx+b,color='#c8402f',label='Free intercept fit');ax.set_title(f'Core {core}: model values, NOT apparatus measurements')
        ax.set_xlabel(f'{xkey} / {xunit}');ax.set_ylabel('1/q / 1');ax.grid(alpha=.2);ax.legend(fontsize=8)
        for r,px,py in zip(selected,x,y):ax.annotate(r['completed_slot'],(px,py),xytext=(4,4),textcoords='offset points',fontsize=9)
        ax=axes[1,col];ax.scatter(x,res,color='#d1741a');ax.axhline(0,color='#555',lw=1);ax.set_xlabel(f'{xkey} / {xunit}');ax.set_ylabel('Residual / 1');ax.grid(alpha=.2)
    output.mkdir(parents=True,exist_ok=False)
    with(output/'processed.csv').open('w',encoding='utf-8-sig',newline='')as stream:
        writer=csv.DictWriter(stream,fieldnames=fields+['fit_residual'],lineterminator='\r\n');writer.writeheader()
        for row in rows:writer.writerow(dict(row,fit_residual=residuals[row['attempt_id']]))
    with(output/'processed.csv').open(encoding='utf-8-sig',newline='')as stream:back=list(csv.DictReader(stream))
    if any(a[k]!=b[k]for a,b in zip(rows,back)for k in fields):raise AssertionError('Original cell string changed')
    fig.savefig(output/'fit-and-residual.png',dpi=160);plt.close(fig)
    report={'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'method':'numpy.linalg.lstsq full-rank, free intercept',
            'model_data_not_experiment':True,'original_cells_retained':468,'processed_columns':40,'fits':fits,'numpy_version':np.__version__}
    (output/'fits.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('source',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args();print(json.dumps(process(args.source,args.output),ensure_ascii=False))
