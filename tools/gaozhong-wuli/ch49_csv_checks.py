"""Validate actual browser downloads against main Fraction oracle, not product API/data attributes."""
import csv,io,math
from fractions import Fraction
from ch49_science import COLUMNS,CURVE_COLUMNS,SEQUENCES,SCOPE,CURVE_SCOPE,model,curve

def validate(path,reasons):
 raw=path.read_bytes();assert raw.startswith(b'\xef\xbb\xbf')and raw.endswith(b'\r\n')
 rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'),newline='')));assert rows[0]==COLUMNS and len(rows)==13
 rows=rows[1:];checks=zeros=0;ids=[];offset=0
 for mode,seq in SEQUENCES.items():
  for value,row in zip(seq,rows[offset:offset+6]):
   assert len(row)==29;d=dict(zip(COLUMNS,row));assert d['record_id']and d['record_id']not in ids;ids.append(d['record_id']);expected=model(mode,value)
   for key,want in expected.items():
    actual=d[key]
    if isinstance(want,Fraction)or isinstance(want,(int,float)):
     if not isinstance(want,Fraction):want=Fraction(str(want))
     a=float(actual);assert math.isfinite(a)
     if want==0:assert actual=='0'and math.copysign(1,a)==1;zeros+=1
     else:assert abs(Fraction(actual)-want)<=abs(want)*Fraction(1,10**12),(key,actual,want)
    else:assert actual==want,(key,actual,want)
    checks+=1
   shielded="'"+reasons[mode]if reasons[mode].lstrip('\x00\x01\x1f\x7f\x85 \t\r\n\u00a0\u2003\ufeff')[0]in'=+-@−＝＋－＠'else reasons[mode]
   assert d['reason']==shielded and d['data_origin']=='simulated'and d['scope']==SCOPE
  offset+=6
 # Repeated scientific fields are equal; ids distinct and full original order retained.
 repeated=0
 for offset,pairs in [(0,[(0,2),(0,4),(1,3),(1,5)]),(6,[(0,4),(1,3),(2,5)])]:
  for a,b in pairs:
   assert rows[offset+a][1:26]==rows[offset+b][1:26];repeated+=25
 return dict(rows=12,columns=29,model_field_checks=checks,exact_zero_checks=zeros,repeated_science_cells=repeated,reason_cells=12,model_generated_not_apparatus_data=True,passed=True)

def validate_curve(path):
 raw=path.read_bytes();assert raw.startswith(b'\xef\xbb\xbf')and raw.endswith(b'\r\n');rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'),newline='')));assert rows[0]==CURVE_COLUMNS and len(rows)==4;checks=0
 for row,want in zip(rows[1:],curve()):
  assert len(row)==7
  for key,actual in zip(CURVE_COLUMNS,row):
   w=want[key]
   if isinstance(w,Fraction):assert abs(Fraction(actual)-w)<=abs(w)*Fraction(1,10**12)
   else:assert actual==w
   checks+=1
 return dict(rows=3,columns=7,checks=checks,source='separate-teacher-preset-not-fixed-E',passed=True)
