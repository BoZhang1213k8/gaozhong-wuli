"""Check actual downloaded ch51 main CSV against pre-product independent rational values. Not classroom certification."""
from pathlib import Path
from fractions import Fraction
import csv,io,json,math,re
R=Path(__file__).resolve().parents[2]
M=R/'books/gaozhong-wuli/review/ch51-interaction-pilot'
CONTRACT=json.loads((M/'contract-approved-v2/interface-contract.json').read_text())
COLUMNS=CONTRACT['csv']['columns']
SEQUENCES={key:CONTRACT['scopes']['core.'+key]['sequence'] for key in ['A','B']}
REFERENCE=json.loads((M/'independent/kernel-plan-before-product/expected.json').read_text())['cases']
EXPECT={c['id']:c['output']for c in REFERENCE}
def number(v):
 if isinstance(v,dict):return float(Fraction(v['Q']))if'Q'in v else v['F']
 return v
def shield(v):
 if v.startswith(('\t','\r','\n'))or v.lstrip().startswith(('=','+','-','@')):return "'"+v
 return v
def near(actual,expected):
 x=float(actual);return math.isfinite(x) and (x==0 if expected==0 else math.isclose(x,expected,rel_tol=1e-11,abs_tol=2e-13))
def validate_csv(path,predictions=None):
 raw=path.read_bytes();assert b'\x00'not in raw
 with path.open(encoding='utf-8-sig',newline='')as f:
  reader=csv.DictReader(f);assert reader.fieldnames==COLUMNS;rows=list(reader)
 assert len(rows)==12 and all(None not in row and all(v is not None for v in row.values())for row in rows)
 ids=[row['attempt_id'] for row in rows];assert len(set(ids))==12
 checked=0
 for core in ['A','B']:
  selected=rows[:6]if core=='A'else rows[6:]
  for slot,(row,setting)in enumerate(zip(selected,SEQUENCES[core]),1):
   exp=EXPECT[core+f'{slot:02d}'];assert row['scope']=='core.'+core
   assert row['completed_slot']==str(slot) and row['record_state']=='complete'
   assert row['setting_name']==('F_V'if core=='A'else'Rx_ohm')
   assert near(row['setting_value'],setting) and row['setting_unit']==('V'if core=='A'else'Ω')
   assert row['prediction_id'] and re.search(r'/a/[1-9]\d*$',row['attempt_id'])
   if predictions is not None:assert row['reason']==shield(predictions[core]),(core,'first prediction lost or text shielding wrong')
   for mapping in CONTRACT['csv']['mapping']:
    field=mapping['column'];source=mapping[core]
    if source is None:assert row[field]=='',(core,slot,field,'requires null')
    elif source.startswith('trial.model.'):
     key=source[len('trial.model.'):];expected=number(exp[key])
     if expected is None:assert row[field]==''
     elif isinstance(expected,(int,float)):assert near(row[field],expected),(core,slot,field,row[field],expected)
     else:assert row[field]==expected,(core,slot,field,row[field],expected)
     checked+=1
   assert row['calibration_id'] if core=='B'else row['calibration_id']==''
   effective=float(row['observed_effective_s']);wall=float(row['wall_elapsed_s'])
   assert all(math.isfinite(x)for x in [effective,wall])and effective>=4 and wall>=3.999 and effective<=wall+.01
   assert row['student_reading_status']in ['reliable','unreliable','not-recorded']
   if row['student_reading_status']=='reliable':assert row['student_reading_value']!=''and math.isfinite(float(row['student_reading_value']))
   else:assert row['student_reading_value']==''
 assert len(set(float(row['F_V'])for row in rows[:6]))==5
 assert len(set(float(row['Rx_truth_ohm'])for row in rows[6:]))==5
 return {'rows':12,'columns':39,'reference_cells':checked,'unique_settings_per_core':5,'original_record_ids':ids,'scope':__doc__}
