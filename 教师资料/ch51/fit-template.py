"""Teacher template: process an actual ch51 main CSV without changing its cells.
Usage: python fit-template.py actual-main.csv NEW_OUTPUT_DIRECTORY
Standard library only. Model data, not measured instrument accuracy.
"""
from pathlib import Path
from decimal import Decimal, localcontext
import argparse,csv,hashlib,json


def process(source, output):
    raw=source.read_bytes()
    with source.open(encoding='utf-8-sig',newline='') as stream:
        reader=csv.DictReader(stream);fields=reader.fieldnames;rows=list(reader)
    if not fields or len(fields)!=39 or len(set(fields))!=39 or len(rows)!=12:
        raise ValueError('Expected unmodified 39-column, 12-complete-row main CSV')
    if any(None in row or any(v is None for v in row.values()) for row in rows):
        raise ValueError('Malformed CSV record')
    if len({row['attempt_id'] for row in rows})!=12:
        raise ValueError('Trial IDs must remain unique, including repeated settings')
    fits={};residuals={}
    with localcontext() as context:
        context.prec=50
        for core,xkey,xunit in [('A','F_V','V'),('B','Rx_truth_ohm','Ω')]:
            selected=[row for row in rows if row['scope']=='core.'+core]
            if len(selected)!=6 or any(row['scope']!='core.'+core for row in selected):
                raise ValueError('Each core requires six complete model records')
            if [row['completed_slot'] for row in selected]!=['1','2','3','4','5','6'] or any(row['record_state']!='complete' for row in selected):
                raise ValueError('Require original complete records in six-slot order')
            xs=[Decimal(row[xkey]) for row in selected]
            qs=[Decimal(row['q']) for row in selected]
            if any(not v.is_finite() for v in xs+qs) or any(q<=0 or q>1 for q in qs):
                raise ValueError('Unsupported/open/invalid q cannot enter reciprocal fit')
            ys=[1/q for q in qs];n=Decimal(len(xs));mx=sum(xs)/n;my=sum(ys)/n
            variance=sum((x-mx)**2 for x in xs)
            if variance==0:raise ValueError('Need distinct settings for free-intercept fit')
            slope=sum((x-mx)*(y-my)for x,y in zip(xs,ys))/variance
            intercept=my-slope*mx
            rs=[y-(slope*x+intercept)for x,y in zip(xs,ys)]
            for row,residual in zip(selected,rs):residuals[row['attempt_id']]=str(residual)
            fits[core]={'x':xkey,'x_unit':xunit,'y':'1/q','y_unit':'1',
                        'slope':str(slope),'slope_unit':xunit+'⁻¹','intercept':str(intercept),
                        'intercept_unit':'1','residual_unit':'1','free_intercept':True,
                        'points':6,'unique_x':len(set(xs)),'attempt_ids':[row['attempt_id']for row in selected],
                        'x_values':[str(v)for v in xs],'y_values':[str(v)for v in ys],
                        'residuals':[str(v)for v in rs]}
    output.mkdir(exist_ok=False,parents=True)
    with(output/'processed.csv').open('w',encoding='utf-8-sig',newline='')as stream:
        writer=csv.DictWriter(stream,fieldnames=fields+['fit_residual'],lineterminator='\r\n')
        writer.writeheader()
        for row in rows:writer.writerow(dict(row,fit_residual=residuals[row['attempt_id']]))
    with(output/'processed.csv').open(encoding='utf-8-sig',newline='')as stream:
        back=list(csv.DictReader(stream))
    if any(row[k]!=copy[k]for row,copy in zip(rows,back)for k in fields):
        raise AssertionError('Original cell text changed')
    report={'source_sha256':hashlib.sha256(raw).hexdigest(),'method':'stdlib Decimal centered free-intercept least squares',
            'model_data_not_experiment':True,'original_cells_retained':len(rows)*len(fields),
            'processed_columns':40,'fits':fits,'scope':'Only actual main CSV; no calibration/boundary/transfer/manual estimates mixed.'}
    (output/'fits.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('source',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args();print(json.dumps(process(args.source,args.output),ensure_ascii=False))
