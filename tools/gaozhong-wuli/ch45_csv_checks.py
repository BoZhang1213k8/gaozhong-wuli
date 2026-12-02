"""Checks of the actual browser-downloaded static-endpoint CSV, against the frozen main rational oracle."""
import csv,io,json
from pathlib import Path
from ch45_science import expected,verify,NULL_FIELDS
R=Path(__file__).resolve().parents[2]
READY=json.loads((R/'books/gaozhong-wuli/review/ch45-interaction-pilot/kernel-ready.json').read_text())
COLUMNS=READY['csv_columns'];VALUES=[.002,.004,.006,.008,.010,.004]
def validate(path,predictions):
    raw=Path(path).read_bytes();assert raw.startswith(b'\xef\xbb\xbf')and raw.endswith(b'\r\n')
    reader=csv.DictReader(io.StringIO(raw.decode('utf-8-sig'),newline=''));assert reader.fieldnames==COLUMNS
    rows=list(reader);assert len(rows)==12
    counts=dict(rows=12,columns=len(COLUMNS),strictSI=0,historicalC3=0,normalized=0,exact_zero=0,nulls=0)
    for mode in ['connected','isolated']:
        rr=[r for r in rows if r['mode']==mode];assert len(rr)==6 and [float(r['d_m'])for r in rr]==VALUES
        for row,d in zip(rr,VALUES):
            science={k:None if row[k]==''else (row[k]if k=='mode'else float(row[k]))for k in READY['sample_fields']}
            result=verify(science,mode,d,True)
            for k,v in result.items():counts[k]+=v
            assert row['complete']=='true'and row['sample_index']=='0'
            text=predictions[mode];shielded="'"+text if text and (text[0].isspace()or text[0] in '=+-@−﹣－')else text
            assert row['prediction_reason']==shielded,(mode,row['prediction_reason'],shielded)
            assert row['summary_scope']=='latest-session-summary; not contemporaneous per trial'
            assert 'static endpoint'in row['science_applicability'] and row['learning_summary']
        first,repeat=rr[1],rr[5]
        assert {k:first[k]for k in READY['sample_fields']}=={k:repeat[k]for k in READY['sample_fields']}
        assert first['trial_id']!=repeat['trial_id']
    return counts
