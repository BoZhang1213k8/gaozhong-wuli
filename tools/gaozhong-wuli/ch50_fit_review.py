"""Compare both independently implemented fits against actual downloaded raw cells; do not execute product or fitters."""
import csv,hashlib,io,json,sys
from decimal import Decimal
from pathlib import Path
raw,numpy,template,out=map(Path,sys.argv[1:])
assert not out.exists()
data=raw.read_bytes();rows=list(csv.reader(io.StringIO(data.decode('utf-8-sig'))));assert len(rows)==13 and len(rows[0])==25
n=json.loads((numpy/'processed-fit.json').read_text());t=json.loads((template/'fit-report.json').read_text());sha=hashlib.sha256(data).hexdigest();assert n['source_sha256']==t['source_sha256']==sha
for p in[numpy/'processed-fit.csv',template/'main-processed-26.csv']:
 table=list(csv.reader(io.StringIO(p.read_text(encoding='utf-8-sig'))));assert len(table)==13 and all(len(r)==26 for r in table)and[r[:25]for r in table]==rows
for fit in n['fits']:
 mode=fit['mode'];wantk,wantb=(Decimal(4),Decimal(0))if mode=='series'else(Decimal(12),Decimal(2));other=t['fits'][mode]
 for actual,want in[(fit['slope'],wantk),(fit['intercept'],wantb),(other['slope'],wantk),(other['intercept'],wantb)]:assert abs(Decimal(str(actual))-want)<Decimal('1e-12')
 assert fit['point_ids']==other['selected_record_ids'];assert len(fit['point_ids'])==6 and len(set(fit['point_ids']))==6
 assert len(set(tuple(x)for x in fit['points_xy']))==5
 assert other['slope_unit']==fit['slope_unit']and other['intercept_unit']==fit['intercept_unit']and fit['free_intercept']is True
 assert all(abs(Decimal(str(e)))<Decimal('1e-12')for e in fit['residuals'])
 assert all(abs(Decimal(e['fit_residual']))<Decimal('1e-12')and e['residual_unit']==fit['residual_unit']for e in other['points'])
assert raw.read_bytes()==data
out.write_text(json.dumps(dict(passed=True,source_sha256=sha,original_cells_retained_each=300,processed_columns_each=26,independent_methods=['NumPy least squares','standard-library Decimal free intercept'],fits=2,points_per_fit=6,unique_points_per_fit=5,duplicates_preserved=True,expected_intercepts={'series':'0 V','parallel':'2 A'},actual_fits_read=True,product_executed=False,scope=__doc__),ensure_ascii=False,indent=2)+'\n');print(out)
