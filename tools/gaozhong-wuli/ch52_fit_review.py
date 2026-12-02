"""Offline audit of two actual ch52 processing runs, source-cell identity and analytic expectations."""
from pathlib import Path
from decimal import Decimal,localcontext
import csv,hashlib,io,json,sys

def table(path):return list(csv.reader(io.StringIO(path.read_text(encoding='utf-8-sig'))))
def main(raw,numpy,decimal,output):
    if output.exists():raise ValueError('Refuse to overwrite previous audit')
    original=raw.read_bytes();source=table(raw);assert len(source)==493 and all(len(r)==33 for r in source)
    reports=[json.loads((p/'fit-summary.json').read_text())for p in[numpy,decimal]]
    sha=hashlib.sha256(original).hexdigest();assert all(r['source_sha256']==sha for r in reports)
    groups={}
    for row in source[1:]:groups.setdefault(row[2],[]).append(row)
    assert len(groups)==12;endpoints=[samples[-1]for samples in groups.values()]
    for p in[numpy,decimal]:
        assert(p/'source-original.csv').read_bytes()==original
        result=table(p/'endpoints.csv');assert result[0]==source[0]and result[1:]==endpoints
    n,d=reports
    derived=[]
    for folder in [numpy,decimal]:
        with(folder/'derived-and-residuals.csv').open(encoding='utf-8-sig',newline='')as stream:derived.append(list(csv.DictReader(stream)))
    assert all(len(rows)==12 for rows in derived)
    source_records={r[2]:i for i,r in enumerate(source[1:],2)}
    endpoint_by_id={r[2]:dict(zip(source[0],r)) for r in endpoints}
    with localcontext()as context:
        context.prec=60
        for core,expected_slope in [('A',Decimal(720)),('B',Decimal(16))]:
            a=n['fits'][core];b=d['fits']['core.'+core]
            assert a['attempt_ids']==b['point_attempt_ids']and len(set(a['attempt_ids']))==6
            assert a['free_intercept']is True and b['intercept_fixed']is False
            assert a['points']==b['n_independent_trials']==6 and a['distinct_x']==5
            assert a['x_unit']==b['x_unit']==('S'if core=='A'else's')
            assert a['y_unit']==b['y_unit']==a['intercept_unit']==b['intercept_unit']=='J'
            assert a['slope_unit']==b['slope_unit']==('J·Ω'if core=='A'else'W')
            for fit in[a,b]:
                assert abs(Decimal(str(fit['slope']))-expected_slope)<Decimal('1e-9')
                assert abs(Decimal(str(fit['intercept'])))<Decimal('1e-9')
            assert max(abs(Decimal(str(v)))for v in a['residuals'])<Decimal('1e-9')
            for method_index,rows in enumerate(derived):
                selected=[r for r in rows if r['scope']=='core.'+core]
                assert [r['attempt_id']for r in selected]==a['attempt_ids']
                fit=a if method_index==0 else b
                for row in selected:
                    origin=endpoint_by_id[row['attempt_id']]
                    assert row['source_sha256']==sha and int(row['source_csv_record'])==source_records[row['attempt_id']]
                    assert row['completed_slot']==origin['completed_slot']
                    x=Decimal(origin['G_S']if core=='A'else origin['T_s'])
                    y=Decimal(origin['Q_J'])if core=='A'else Decimal(origin['W_J'])-Decimal(origin['Q_J'])
                    assert abs(Decimal(row['x'])-x)<Decimal('1e-9') and abs(Decimal(row['y'])-y)<Decimal('1e-9')
                    expected_residual=y-(Decimal(str(fit['slope']))*x+Decimal(str(fit['intercept'])))
                    actual=Decimal(row['fit_residual_J']if method_index==0 else row['residual_J'])
                    assert abs(actual-expected_residual)<Decimal('1e-9') and abs(actual)<Decimal('1e-9')
                    if method_index==1:assert abs(Decimal(row['y_fit_J'])+actual-y)<Decimal('1e-9')
    assert raw.read_bytes()==original
    result={'source_sha256':sha,'source_rows':492,'source_columns':33,'source_cells_retained_each':16236,
            'endpoint_original_cells_retained_each':396,'independent_trials':12,'free_intercepts':True,
            'six_points_five_unique_x_each':True,'derived_source_ids_rows_xy_and_both_residuals_verified':True,'analytic_expectations':{'A':{'slope':'720 J·Ω','intercept':'0 J'},'B':{'slope':'16 W','intercept':'0 J'}},
            'methods':['NumPy lstsq with constant column','Decimal centered least squares precision60'],
            'tolerance_slope_intercept_residual':'1e-9 absolute','model_not_measurement':True,'scope':__doc__}
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main(*map(Path,sys.argv[1:]))
