"""Process actual ch59 exports with exact rational arithmetic; never replace source cells.

Usage: python3 process-data.py main.csv time.csv NEW_OUTPUT_DIRECTORY
This checks a prescribed model, not an independent experimental measurement of c.
"""
import csv
import hashlib
import json
import sys
from fractions import Fraction as F
from pathlib import Path


def read_csv(path,kind,count):
    with path.open(encoding='utf-8',newline='') as stream:
        reader=csv.DictReader(stream)
        fields=reader.fieldnames
        rows=list(reader)
    if fields is None or len(fields)!=52 or len(set(fields))!=52 or len(rows)!=count:
        raise ValueError('Expected chapter59 export dimensions: '+kind)
    if any(set(row)!=set(fields) or row['schema_version']!='ch59.'+kind+'.v1' for row in rows):
        raise ValueError('Not a complete chapter59 '+kind+' export')
    return fields,rows


def fit(points,x_unit,y_unit):
    n=len(points)
    mean_x=sum(x for x,y in points)/n
    mean_y=sum(y for x,y in points)/n
    denominator=sum((x-mean_x)**2 for x,y in points)
    if denominator==0:
        raise ValueError('At least two distinct conditions are needed for a line')
    slope=sum((x-mean_x)*(y-mean_y) for x,y in points)/denominator
    intercept=mean_y-slope*mean_x
    return dict(slope=str(slope),free_intercept=str(intercept),x_unit=x_unit,y_unit=y_unit,
                points=[dict(x=str(x),y=str(y),fitted=str(slope*x+intercept),
                             residual=str(y-slope*x-intercept)) for x,y in points])


def write_csv(path,fields,rows):
    with path.open('w',encoding='utf-8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main():
    if len(sys.argv)!=4:
        raise SystemExit(__doc__)
    main_path,time_path,output=map(Path,sys.argv[1:])
    main_fields,rows=read_csv(main_path,'main',12)
    time_fields,times=read_csv(time_path,'time',70)
    if output.exists():
        raise ValueError('Output directory must be new; source exports are never overwritten')
    by_core={key:[row for row in rows if row['core']==key] for key in ['A','B']}
    if any(len(group)!=6 for group in by_core.values()):
        raise ValueError('Expected six original conditions in each core')
    if any(row['source_kind']!='given_deterministic_model' or F(row['t_ns'])!=10 for row in rows):
        raise ValueError('Use original fixed-time model exports, not manual estimates')
    points_a=[(F(row['inverse_frequency_s']),F(row['wavelength_m'])) for row in by_core['A']]
    points_b=[(F(row['receiver_distance_m']),F(row['ideal_one_way_time_ns'])) for row in by_core['B']]
    fits={'A':fit(points_a,'s','m'),'B':fit(points_b,'m','ns')}
    exact_reciprocal=fit([(1/F(row['frequency_Hz']),F(row['wavelength_m'])) for row in by_core['A']],'s','m')
    fits['A']['speed_from_slope_m_per_s']=fits['A']['slope']
    slope_b=F(fits['B']['slope'])
    fits['B']['speed_from_inverse_slope_m_per_s']=None if slope_b==0 else str(F(10**9)/slope_b)
    # The raw inverse-frequency column stays the default fit. The comparison is separately named.
    derived=['analysis_x_fraction','analysis_y_fraction','fitted_y_fraction','residual_fraction','reciprocal_from_frequency_Hz_fraction']
    indices={'A':0,'B':0};augmented=[]
    for row in rows:
        key=row['core'];point=fits[key]['points'][indices[key]];indices[key]+=1
        augmented.append({**row,**dict(zip(derived,[point['x'],point['y'],point['fitted'],point['residual'],str(1/F(row['frequency_Hz'])) if key=='A' else '']))})
    if any(row[key]!=new[key] for row,new in zip(rows,augmented) for key in main_fields):
        raise AssertionError('Original cells changed')
    zero_rows=[row for row in by_core['B'] if F(row['receiver_distance_m'])==0]
    if len(zero_rows)!=1 or any(F(row['ideal_one_way_time_ns'])!=0 or row['ordinary_distance_time_ratio_m_per_s']!='' or row['ordinary_ratio_applicable']!='false' for row in zero_rows):
        raise ValueError('Zero path must retain zero time but undefined ordinary quotient')
    output.mkdir(parents=True)
    write_csv(output/'processed-main.csv',main_fields+derived,augmented)
    write_csv(output/'processed-time.csv',time_fields,times)
    sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
    analysis=dict(our_score=None,formal_acceptance=False,source='actual_given_model_exports_not_measurements',
                  main_input_sha256=sha(main_path),time_input_sha256=sha(time_path),
                  processor_sha256=sha(Path(__file__)),original_main_cells=624,original_time_cells=3640,
                  original_cells_preserved=4264,derived_main_columns=derived,fits=fits,
                  exact_reciprocal_comparison=exact_reciprocal,
                  comparison_note='Only this secondary fit recomputes 1/f from exported frequency_Hz as a Fraction. It does not replace exported inverse_frequency_s or the default fit/residuals.',
                  limits=['Same prescribed model, not an independent measurement of vacuum speed.',
                          'Keep decimal/binary64 effects and exact nonzero residuals; no epsilon zeroing.',
                          'Zero path participates in the B line, never in a 0/0 speed quotient.',
                          'Five field samples cannot estimate frequency or time-averaged energy.'])
    (output/'analysis.json').write_text(json.dumps(analysis,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({key:value for key,value in analysis.items() if key not in ['fits','exact_reciprocal_comparison']},ensure_ascii=False))


if __name__=='__main__':
    main()
