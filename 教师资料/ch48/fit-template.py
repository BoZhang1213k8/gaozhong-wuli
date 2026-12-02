"""CH48 real-download analysis template. Standard library only; source delivered unexecuted.

python3 implementation-fit-template.py /absolute/actual-download.csv --output /absolute/new-dir
Never imports the product kernel. Uses Decimal80, 15 free-intercept fits, and preserves
all 31 source cells and the original bytes. This is model data, not measured data.
"""
import argparse
import csv
from decimal import Decimal, localcontext
import hashlib
import html
import io
import json
from pathlib import Path

SAMPLE_FIELDS = ['sample_index','t_s','phase','U_V','I_A','R_material_ohm','R_from_UI_ohm','G_S','E_x_V_per_m','Q_signed_C','W_dissipated_J','x_mean_m','vx_mean_m_per_s','ax_mean_m_per_s2','F_electric_x_N','F_collision_x_N','F_net_x_N']
FIELDS = ['trial_id','sequence','mode','parameter_value','parameter_unit','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso','event','t_end_s','sample_step_s'] + SAMPLE_FIELDS + ['latest_session_summary','summary_scope']
EXTRA = ['Q_t_fit_residual_C','I_parameter_fit_residual_A','R_inverse_section_fit_residual_ohm']
SCOPE = 'latest-session-summary; not contemporaneous per trial'
ORDERS = {'voltage':[Decimal(x) for x in ['-6','0','3','6','12','6']], 'section':[Decimal(x) for x in ['0','.5','1','2','4','1']]}
D = Decimal


def number(value):
    result = D(value)
    if not result.is_finite():
        raise ValueError('Expected finite numeric cell')
    return result


def fit(points):
    """x,y are Decimal; centered least squares estimates both slope and intercept."""
    n = len(points)
    if n < 2:
        raise ValueError('At least two fit points required')
    mx = sum((p[0] for p in points), D(0)) / n
    my = sum((p[1] for p in points), D(0)) / n
    xx = sum(((p[0]-mx)**2 for p in points), D(0))
    if xx == 0:
        raise ValueError('No variation in fit x')
    slope = sum(((p[0]-mx)*(p[1]-my) for p in points), D(0)) / xx
    intercept = my-slope*mx
    residuals = [p[1]-(slope*p[0]+intercept) for p in points]
    yy = sum(((p[1]-my)**2 for p in points), D(0))
    r2 = None if yy == 0 else D(1)-sum((r*r for r in residuals), D(0))/yy
    return {'n':n,'slope':str(slope),'intercept':str(intercept),'R2':'' if r2 is None else str(r2),'max_abs_residual':str(max(abs(r) for r in residuals))}, residuals


def write_csv(path, headers, rows):
    with path.open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream,quoting=csv.QUOTE_ALL,lineterminator='\r\n')
        writer.writerow(headers)
        writer.writerows(rows)


def svg_plot(group, points, result, x, y):
    """Export a scientific figure from the actual selected points only."""
    width,height = D(270),D(125)
    xmin,xmax=min(p[0] for p in points),max(p[0] for p in points)
    ymin,ymax=min(p[1] for p in points),max(p[1] for p in points)
    if ymin == ymax:
        ymin-=1; ymax+=1
    # Decimal is used through plotting coordinate conversion; no binary float fitting.
    px=lambda v: D(x+45)+width*(v-xmin)/(xmax-xmin)
    py=lambda v: D(y+170)-height*(v-ymin)/(ymax-ymin)
    escape=html.escape
    parts=[f'<g><text x="{x+10}" y="{y+20}" font-size="13">{escape(group)}</text>',f'<path d="M{x+45} {y+45}V{y+170}H{x+315}" fill="none" stroke="#555"/>']
    for fraction in [D(0),D('.5'),D(1)]:
        xx=xmin+fraction*(xmax-xmin); yy=ymin+fraction*(ymax-ymin)
        parts.append(f'<text x="{px(xx)}" y="{y+190}" text-anchor="middle" font-size="9">{escape(format(xx,".4g"))}</text>')
        parts.append(f'<text x="{x+40}" y="{py(yy)}" text-anchor="end" font-size="9">{escape(format(yy,".4g"))}</text>')
    k,b=D(result['slope']),D(result['intercept'])
    parts.append(f'<path d="M{px(xmin)} {py(k*xmin+b)}L{px(xmax)} {py(k*xmax+b)}" stroke="#c8402f" fill="none"/>')
    for xx,yy in points:
        parts.append(f'<circle cx="{px(xx)}" cy="{py(yy)}" r="2" fill="#2f6fd0"/>')
    parts.append(f'<text x="{x+45}" y="{y+208}" font-size="10">{escape(result["x_unit"])} → {escape(result["y_unit"])}</text></g>')
    return ''.join(parts)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input',type=Path)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    raw=args.input.read_bytes()
    table=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'),newline='')))
    if not table or table[0] != FIELDS:
        raise ValueError('Expected exact original 31-column header')
    rows=table[1:]
    if not rows or any(len(row)!=31 for row in rows):
        raise ValueError('Expected complete original 31-column records')
    records=[dict(zip(FIELDS,row)) for row in rows]
    blocks=[]
    for index,record in enumerate(records):
        if record['summary_scope']!=SCOPE:
            raise ValueError('Unexpected summary scope')
        j=number(record['sample_index'])
        if j == 0:
            blocks.append([])
        if not blocks:
            raise ValueError('Each trial block must start with sample 0')
        blocks[-1].append(index)
    if len(blocks)!=12:
        raise ValueError('Expected twelve complete trial blocks, including repetitions')
    counts={'voltage':0,'section':0}
    endpoints={'voltage':[],'section':[]}
    for block in blocks:
        if len(block)!=101:
            raise ValueError('Expected 101 samples per complete trial')
        first=records[block[0]]
        mode=first['mode']; position=counts.get(mode,-1)
        if position<0 or position>=6 or number(first['parameter_value'])!=ORDERS[mode][position]:
            raise ValueError('Unexpected required parameter sequence')
        counts[mode]+=1
        if first['parameter_unit']!=('V' if mode=='voltage' else 'mm^2'):
            raise ValueError('Unexpected parameter unit')
        identity=[first[k] for k in ['trial_id','sequence','mode','parameter_value','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso']]
        for j,index in enumerate(block):
            r=records[index]
            if [r[k] for k in ['trial_id','sequence','mode','parameter_value','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso']]!=identity:
                raise ValueError('Trial metadata changed within block')
            if number(r['sample_index'])!=j or number(r['t_s'])!=D(j)/5 or number(r['t_end_s'])!=20 or number(r['sample_step_s'])!=D('.2'):
                raise ValueError('Unexpected discrete sampling domain')
        endpoints[mode].append(block[-1])
    if counts!={'voltage':6,'section':6}:
        raise ValueError('Expected six trials per mode')
    # Original data never overwritten. New analysis directory is mandatory.
    args.output.mkdir(parents=True,exist_ok=False)
    (args.output/'original-31-columns-preserved.csv').write_bytes(raw)
    residuals=[['','',''] for _ in rows]
    summaries=[];selected=[];figures=[]
    def add_group(group, indices, x_key, y_key, x_unit, y_unit, target_column, inverse=False):
        points=[((D(1)/number(records[i][x_key])) if inverse else number(records[i][x_key]),number(records[i][y_key])) for i in indices]
        result,errors=fit(points)
        result={'group_id':group,'x_unit':x_unit,'y_unit':y_unit,**result}
        summaries.append(result);figures.append((group,points,result))
        for i,point,error in zip(indices,points,errors):
            residuals[i][target_column]=str(error)
            selected.append([group,i+1,records[i]['trial_id'],records[i]['sequence'],records[i]['sample_index'],str(point[0]),str(point[1]),str(error)])
    with localcontext() as ctx:
        ctx.prec=80
        for ordinal,block in enumerate(blocks,1):
            add_group('Q-t trial '+str(ordinal),block,'t_s','Q_signed_C','s','C',0)
        add_group('I-U voltage endpoints',endpoints['voltage'],'parameter_value','I_A','V','A',1)
        add_group('I-S section endpoints',endpoints['section'],'parameter_value','I_A','mm^2','A',1)
        positive=[i for i in endpoints['section'] if number(records[i]['parameter_value'])>0]
        add_group('R-1/S positive section endpoints',positive,'parameter_value','R_material_ohm','1/mm^2','ohm',2,True)
    write_csv(args.output/'processed-34-columns.csv',FIELDS+EXTRA,[row+extra for row,extra in zip(rows,residuals)])
    # Read back only our output cells, not the product, to protect the original 31 values.
    with (args.output/'processed-34-columns.csv').open(encoding='utf-8-sig',newline='') as stream:
        processed=list(csv.reader(stream))
    if [r[:31] for r in processed[1:]]!=rows:
        raise ValueError('Original cells were not preserved')
    fit_fields=['group_id','x_unit','y_unit','n','slope','intercept','R2','max_abs_residual']
    write_csv(args.output/'fits-15-free-intercept.csv',fit_fields,[[s[k] for k in fit_fields] for s in summaries])
    write_csv(args.output/'selected-fit-points.csv',['group_id','source_record','trial_id','sequence','sample_index','x','y','residual'],selected)
    with localcontext() as ctx:
        ctx.prec=80
        svg='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1140" viewBox="0 0 1080 1140"><rect width="1080" height="1140" fill="#fbfaf5"/><text x="15" y="25" font-size="16">CH48 model data; actual downloaded records; free intercept</text>'
        for ordinal,(group,points,result) in enumerate(figures):
            svg+=svg_plot(group,points,result,(ordinal%3)*360,40+(ordinal//3)*220)
        svg+='</svg>'
    (args.output/'fits-15.svg').write_text(svg,encoding='utf-8')
    (args.output/'analysis-manifest.json').write_text(json.dumps({'source_file':str(args.input.resolve()),'source_sha256':hashlib.sha256(raw).hexdigest(),'source_records':len(rows),'fits':len(summaries),'precision':80,'free_intercept':True,'original_31_cells_preserved':True,'modelGenerated':True,'measured':False,'teachingGrade':None,'causalVerified':False,'completionVerified':False},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    main()
