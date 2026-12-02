"""Checks actual ch48 CSV downloads against separate exact-rational reference; no product import."""
import csv,io,math,re
from collections import OrderedDict
from pathlib import Path
from ch48_science import COLUMNS,SAMPLE_FIELDS,SEQUENCES,expected_model,state,verify
SCOPE='latest-session-summary; not contemporaneous per trial'
# ECMAScript WhiteSpace and LineTerminator plus contract C0/C1. Python \s is broader; enumerate explicitly.
LEADING='\u0009\u000b\u000c\u0020\u00a0\ufeff\u000a\u000d\u2028\u2029\u1680\u202f\u205f\u3000'+''.join(chr(i)for i in range(0x2000,0x200b))+''.join(chr(i)for i in range(32))+''.join(chr(i)for i in range(127,160))
def shield(s):return "'"+s if s.lstrip(LEADING).startswith(tuple('=+-@−＝＋－＠'))else s
def validate(path,predictions=None):
 raw=Path(path).read_bytes();assert raw.startswith(b'\xef\xbb\xbf')and raw.endswith(b'\r\n');rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'),newline='')));assert rows[0]==COLUMNS and all(len(r)==31 for r in rows)and len(rows)==1213
 records=[dict(zip(COLUMNS,r))for r in rows[1:]];groups=OrderedDict()
 for r in records:groups.setdefault(r['trial_id'],[]).append(r)
 assert len(groups)==12
 counts=dict(rows=1212,columns=31,complete_trials=12,SI_checks=0,exact_zero_checks=0,null_checks=0,text_checks=0,repeated_science_cells=0,model_generated_not_apparatus_data=True)
 order=[(m,v)for m,seq in SEQUENCES.items()for v in seq];previous=0;summary=None;science=[]
 for (tid,rr),(mode,value)in zip(groups.items(),order):
  assert len(rr)==101;m=expected_model(mode,value);seq=int(rr[0]['sequence']);assert seq>previous;previous=seq;block=[]
  for j,row in enumerate(rr):
   assert row['trial_id']==tid and int(row['sequence'])==seq and row['mode']==mode and float(row['parameter_value'])==value and row['parameter_unit']==m['parameter_unit']and row['event']==m['event']
   assert row['ui_started_iso']and row['ui_completed_iso']and row['summary_scope']==SCOPE and float(row['t_end_s'])==20 and float(row['sample_step_s'])==.2
   w=state(mode,value,j);got={}
   for k in SAMPLE_FIELDS:
    if isinstance(w[k],str):got[k]=row[k];counts['text_checks']+=1
    elif w[k]is None:assert row[k]=='';(counts.update(null_checks=counts['null_checks']+1));got[k]=None
    else:
     assert row[k]and not row[k].startswith("'"),(k,row[k]);got[k]=float(row[k]);counts['SI_checks']+=1
     if w[k]==0:counts['exact_zero_checks']+=1;assert row[k]=='0',(k,row[k])
   verify(got,w)
   if predictions is not None:assert row['prediction_reason']==shield(predictions[mode])
   if summary is None:summary=row['latest_session_summary']
   assert summary==row['latest_session_summary']
   block.append([row[k]for k in ['parameter_value','parameter_unit','event','t_end_s','sample_step_s']+SAMPLE_FIELDS])
  science.append(block)
 for first,last in [(3,5),(8,11)]:
  assert science[first]==science[last];counts['repeated_science_cells']+=len(science[first])*len(science[first][0])
 counts['passed']=True;return counts
