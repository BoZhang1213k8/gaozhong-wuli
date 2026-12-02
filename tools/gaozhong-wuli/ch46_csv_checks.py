"""Validate actual browser downloads against frozen main equations; no synthetic CSV substitute."""
from pathlib import Path
import csv,json,math
from ch46_science import reference,state,times,expected_model,close,SEQUENCES,K0
R=Path(__file__).resolve().parents[2];READY=json.loads((R/'books/gaozhong-wuli/review/ch46-interaction-pilot/kernel-ready.json').read_text());COLUMNS=READY['csv_columns']
SCOPE='latest-session-summary; not contemporaneous per trial'
def shield(text):
 import re
 return "'"+text if re.match(r'^[\s\x00-\x1f\x7f-\x9f]*[=+\-@−]',text)else text

def validate(path,predictions=None):
 with Path(path).open(encoding='utf-8-sig',newline='')as f:
  reader=csv.DictReader(f);assert reader.fieldnames==COLUMNS;rows=list(reader)
 raw=Path(path).read_bytes();assert raw.startswith(b'\xef\xbb\xbf')and raw.endswith(b'\r\n')
 groups=[]
 for row in rows:
  assert list(row)==COLUMNS and None not in row and None not in row.values()
  if not groups or groups[-1][0]['trial_id']!=row['trial_id']:groups.append([])
  groups[-1].append(row)
 flat=[(mode,u)for mode,seq in SEQUENCES.items()for u in seq];assert len(groups)==14 and len({g[0]['trial_id']for g in groups})==14
 counts=dict(strict_SI_checks=0,historical_C3_checks=0,exact_zero_checks=0,null_checks=0,string_checks=0,normalized_energy_checks=0)
 summaries=set();previous_sequence=0
 for sequence,(group,(mode,U))in enumerate(zip(groups,flat),1):
  assert len(group)==101
  actual_sequence=int(group[0]['sequence']);assert actual_sequence>previous_sequence;previous_sequence=actual_sequence
  model=reference(mode,U);metadata=expected_model(mode,U);ts=times(model);assert len(ts)==101
  for row,t in zip(group,ts):
   assert int(row['sequence'])==actual_sequence and row['mode']==mode and float(row['parameter_value'])==U
   want={**{key:metadata[key]for key in COLUMNS if key in metadata},**state(model,t)}
   for key,w in want.items():
    v=row[key]
    if w is None:assert v=='',(key,v,mode,U);counts['null_checks']+=1
    elif isinstance(w,str):assert v==w,(key,v,w);counts['string_checks']+=1
    else:
     assert v and not v.startswith("'");n=float(v)
     try:close(n,w)
     except AssertionError as e:raise AssertionError((mode,U,t,key,n,w))from e
     assert abs(n-w)<=max(1e-8,.01*abs(w));counts['strict_SI_checks']+=1;counts['historical_C3_checks']+=1;counts['exact_zero_checks']+=w==0
   energy=(float(row['K_J'])-K0-float(row['W_electric_J']))/K0;assert abs(energy)<1e-12
   assert float(row['W_electric_J'])+float(row['delta_Ep_J'])==0;counts['normalized_energy_checks']+=2
   assert row['summary_scope']==SCOPE;summaries.add(row['latest_session_summary'])
   if predictions is not None:assert row['prediction_reason']==shield(predictions[mode])
 assert len(rows)==1414 and len(summaries)==1
 for first,repeat in [(1,5),(10,13)]:
  assert all(all(a[k]==b[k]for k in COLUMNS[8:35])for a,b in zip(groups[first],groups[repeat])),(first,repeat)
 return dict(passed=True,complete_trials=14,rows=len(rows),columns=len(COLUMNS),**counts,repeated_science_cells_identical=2*101*27,model_generated_not_apparatus_data=True)
