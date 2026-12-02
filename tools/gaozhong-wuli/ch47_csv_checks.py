"""Verify actual ch47 downloads against frozen independent main equations; no candidate API evaluation."""
import csv,io,json,math,re
from collections import OrderedDict
from pathlib import Path
from ch47_science import COLUMNS,SAMPLE_FIELDS,SEQUENCES,expected_model,state,times,verify,SCALES
SCOPE='latest-session-summary; not contemporaneous per trial'
def shield(s):return "'"+s if re.match(r'^[\s\x00-\x1f\x7f-\x9f]*[=+\-@\u2212]',s)else s
def validate(path,predictions=None):
 raw=Path(path).read_bytes();assert raw.startswith(b'\xef\xbb\xbf')and raw.endswith(b'\r\n');rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))));assert rows[0]==COLUMNS;records=[dict(zip(COLUMNS,r))for r in rows[1:]];assert all(len(r)==31 for r in rows)and len(records)==1212
 groups=OrderedDict()
 for r in records:groups.setdefault(r['trial_id'],[]).append(r)
 assert len(groups)==12
 counts=dict(rows=1212,columns=31,complete_trials=12,SI_checks=0,exact_zero_checks=0,null_checks=0,text_checks=0,repeated_science_cells=0,model_generated_not_apparatus_data=True)
 expected_order=[(mode,v)for mode,values in SEQUENCES.items()for v in values];previous=0;seen_summary=None;science=[]
 for (trial_id,rr),(mode,value)in zip(groups.items(),expected_order):
  model=expected_model(mode,value);tt=times(mode,value);assert len(rr)==len(tt)==101;assert rr[0]['mode']==mode and float(rr[0]['parameter_value'])==value;seq=int(rr[0]['sequence']);assert seq>previous;previous=seq;block=[]
  for row,t in zip(rr,tt):
   assert row['trial_id']==trial_id and int(row['sequence'])==seq and row['mode']==mode and float(row['parameter_value'])==value and row['parameter_unit']==model['parameter_unit']and row['event']==model['event']
   assert row['ui_started_iso']and row['ui_completed_iso']and row['summary_scope']==SCOPE
   assert float(row['t_end_s'])==model['t_end_s']
   cut=model['t_cutoff_s'];assert (row['t_cutoff_s']=='')if cut is None else(float(row['t_cutoff_s'])==cut)
   want=state(mode,value,t);got={}
   for key in SAMPLE_FIELDS:
    if key=='phase':got[key]=row[key];counts['text_checks']+=1
    elif want[key]is None:assert row[key]=='';(counts.update(null_checks=counts['null_checks']+1));got[key]=None
    else:
     assert row[key]!=''and not row[key].startswith("'"),(key,row[key]);got[key]=float(row[key]);counts['SI_checks']+=1
     if want[key]==0:counts['exact_zero_checks']+=1
   verify(got,want)
   if predictions is not None:assert row['prediction_reason']==shield(predictions[mode])
   # Summary is an export-time primitive text; contract does not require JSON.
   if seen_summary is None:seen_summary=row['latest_session_summary']
   assert row['latest_session_summary']==seen_summary
   block.append([row[k]for k in ['parameter_value','parameter_unit','event','t_end_s','t_cutoff_s']+SAMPLE_FIELDS])
  science.append(block)
 for first,last in [(2,5),(8,11)]:
  assert science[first]==science[last];counts['repeated_science_cells']+=len(science[first])*len(science[first][0])
 counts['passed']=True;return counts
