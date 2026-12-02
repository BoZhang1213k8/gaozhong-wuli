"""Process actual CH56 model CSV with Python standard library.
Usage: python3 process-data.py MAIN.csv OUTPUT_DIRECTORY
Not an experiment or classroom-understanding assessment.
"""
import csv
import hashlib
import json
import sys
from fractions import Fraction
from html import escape
from pathlib import Path


def fit(rows):
    x = [Fraction(r['setting_value']) for r in rows]
    y = [Fraction(r['total_Bx_uT']) for r in rows]
    n = len(x)
    denominator = n * sum(v * v for v in x) - sum(x) ** 2
    if denominator == 0:
        raise ValueError('Fitting requires distinct signed currents')
    slope = (n * sum(a * b for a, b in zip(x, y)) - sum(x) * sum(y)) / denominator
    intercept = (sum(y) - slope * sum(x)) / n
    residuals = [b - slope * a - intercept for a, b in zip(x, y)]
    return {'x_quantity':'I / A','y_quantity':'Bx / µT','slope_uT_per_A':str(slope),
            'free_intercept_uT':str(intercept),'residuals_uT':list(map(str,residuals)),
            'duplicate_conditions_are_not_independent_experiments':True}


def chart(rows, title):
    items = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 350" role="img" aria-label="'+escape(title)+'">']
    for offset, field, label in [(0,'total_Bx_uT','Bx / µT'),(450,'magnitude_uT','|B| / µT')]:
        items.append(f'<path d="M{offset+55} 45V280H{offset+415}" fill="none" stroke="#263731"/>')
        items.append(f'<text x="{offset+10}" y="25">{label}</text><text x="{offset+365}" y="325">I / A</text>')
        for v in [-4,-2,0,2,4]:
            xx=offset+55+(v+4)*42
            items.append(f'<text x="{xx}" y="303">{v}</text>')
        for v in ([-8,0,8] if field=='total_Bx_uT' else [0,4,8]):
            yy=160-v*13 if field=='total_Bx_uT' else 280-v*26
            items.append(f'<text x="{offset+20}" y="{yy}">{v}</text><path d="M{offset+55} {yy}H{offset+415}" stroke="#ddd"/>')
        for r in rows:
            x=offset+55+(float(Fraction(r['setting_value']))+4)*42
            value=float(Fraction(r[field]));y=160-value*13 if field=='total_Bx_uT' else 280-value*26
            items.append(f'<circle cx="{x}" cy="{y}" r="5" fill="#2f6fd0"/>')
    items.append('</svg>')
    return ''.join(items)


def main():
    source=Path(sys.argv[1]).resolve();output=Path(sys.argv[2]).resolve()
    output.mkdir(parents=True,exist_ok=False)
    with source.open(encoding='utf-8',newline='') as stream:
        rows=list(csv.DictReader(stream))
    if len(rows)!=12 or any(r['schema_version']!='ch56.main.v1' for r in rows):
        raise ValueError('Expected 12 CH56 model condition rows')
    if len({r['record_id'] for r in rows})!=12:
        raise ValueError('Raw record IDs must remain distinct')
    results={}
    for key,expected in [('A',[-4,-2,0,2,4,2]),('B',[0,1,2,3,4,1])]:
        group=[r for r in rows if r['core']==key]
        if [Fraction(r['setting_value']) for r in group]!=list(map(Fraction,expected)):
            raise ValueError('Unexpected manual condition sequence')
        for r in group:
            if r['source_kind']!='fictional_deterministic_model':
                raise ValueError('Do not relabel measurements as this model')
            for axis in ['x','y']:
                residual=Fraction(r[f'total_B{axis}_uT'])-Fraction(r[f'wire_B{axis}_uT'])-Fraction(r[f'background_B{axis}_uT'])
                if residual!=Fraction(r[f'residual_{axis}_uT']):
                    raise ValueError('Composition residual disagrees with exported fields')
            zero=Fraction(r['magnitude_uT'])==0
            if zero!=(r['direction_defined']=='false') or zero and (r['direction']!='' or r['angle_deg']!=''):
                raise ValueError('Zero field must not have a fabricated direction')
        results[key]=fit(group)
        (output/f'{key}-model-points.svg').write_text(chart(group,key+' model conditions'),encoding='utf-8')
    report={'our_score':None,'input_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
            'rows':12,'fits':results,'zero_truth_comparison':'absolute residual; no invented relative percentage',
            'limits':['Given-calibration model processing, not experimental validation.',
                      'Fit signed Bx, not a single line across the V-shaped B magnitude.',
                      'No t/x/v/a/F dynamics, measurement uncertainty or population learning claim.']}
    (output/'analysis.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False))


if __name__=='__main__':
    main()
