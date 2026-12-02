"""Fit actual browser downloads, never generate raw teaching observations.
Usage: uv run --with numpy --with matplotlib python tools/gaozhong-wuli/ch50_fit.py INPUT.csv OUT
Two independent free-intercept fits; the extra residual column has mode-specific units.
"""
import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from ch50_science import COLUMNS, SEQUENCES, reference, numeric_match


def main(source, out):
    assert not out.exists(), 'Do not overwrite an existing fit run'
    raw = source.read_bytes()
    rows = list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))))
    assert rows[0] == COLUMNS and len(rows) == 13 and all(len(r) == 25 for r in rows)
    records = [dict(zip(COLUMNS, row)) for row in rows[1:]]
    assert len({r['record_id'] for r in records}) == 12
    danger = re.compile(r'^[\s\x00-\x1f\x7f-\x9f]*[=+\-@−＝＋－＠]')
    assert all(not danger.match(row[key]) for row in records for key in ['record_id', 'reason']), 'Expected literal-shielded original text cells'
    for row, (mode, setting) in zip(records, [(m, s) for m in SEQUENCES for s in SEQUENCES[m]]):
        assert row['mode'] == mode and row['setting'] == str(setting)
        assert row['validity'] == 'valid_model_state' and row['data_origin'] == 'simulated'
        assert row['scope'] == 'steady-ideal-source; fixed-U=12V; not-apparatus'
        for key, expected in reference(mode, setting).items():
            if expected is None:
                assert row[key] == ''
            elif isinstance(expected, str) or key == 'setting':
                assert row[key] == str(expected)
            else:
                assert numeric_match(float(row[key]), expected), (key, row[key], expected)
    reports, residuals, selected = [], {}, []
    fig, axes = plt.subplots(2, 2, figsize=(12, 8), constrained_layout=True)
    for j, (mode, xkey, ykey, xunit, yunit, kunit, wantk, wantb) in enumerate([
        ('series', 'I1_A', 'U1_V', 'A', 'V', 'ohm', 4, 0),
        ('parallel', 'G2_S', 'I0_A', 'S', 'A', 'V', 12, 2)
    ]):
        group = [row for row in records if row['mode'] == mode]
        assert len(group) == 6
        x = np.array([float(row[xkey]) for row in group])
        y = np.array([float(row[ykey]) for row in group])
        assert len(set(x)) == 5
        k, b = np.linalg.lstsq(np.column_stack([x, np.ones_like(x)]), y, rcond=None)[0]
        fitted = k * x + b
        error = y - fitted
        assert abs((k - wantk) / wantk) < 1e-12
        assert abs(b - wantb) < 1e-12 if wantb == 0 else abs((b - wantb) / wantb) < 1e-12
        ids = [row['record_id'] for row in group]
        for row, xx, yy, ff, ee in zip(group, x, y, fitted, error):
            residuals[row['record_id']] = format(float(ee), '.17g')
            selected.append([row['record_id'], mode, xkey, xunit, repr(float(xx)),
                             ykey, yunit, repr(float(yy)), repr(float(ff)), repr(float(ee))])
        reports.append(dict(mode=mode, point_ids=ids, points=6, unique_x=5, duplicates_retained=True,
                            x_field=xkey, x_unit=xunit, y_field=ykey, y_unit=yunit,
                            slope=float(k), slope_unit=kunit, intercept=float(b),
                            intercept_unit=yunit, residual_unit=yunit, free_intercept=True,
                            points_xy=list(zip(x.tolist(), y.tolist())), fitted=fitted.tolist(),
                            residuals=error.tolist(), SSE=float(np.sum(error * error))))
        a, r = axes[0, j], axes[1, j]
        a.scatter(x, y)
        xx = np.array([min(x), max(x)])
        a.plot(xx, k * xx + b, color='tomato')
        a.set(xlabel=xkey + ' / ' + xunit, ylabel=ykey + ' / ' + yunit,
              title=mode + ': k=' + format(k, '.10g') + ' ' + kunit + ', b=' + format(b, '.8g') + ' ' + yunit)
        r.scatter(x, error)
        r.axhline(0, color='gray')
        r.set(xlabel=xkey + ' / ' + xunit, ylabel='residual / ' + yunit)
        for ax in [a, r]:
            ax.grid(alpha=.3)
    fig.suptitle('Ch50 deterministic simulated steady states, not apparatus measurements; free intercepts')
    out.mkdir(parents=True)
    processed = [rows[0] + ['fit_residual']] + [r + [residuals[r[0]]] for r in rows[1:]]
    with (out / 'processed-fit.csv').open('w', encoding='utf-8-sig', newline='') as stream:
        csv.writer(stream, lineterminator='\r\n', quoting=csv.QUOTE_ALL).writerows(processed)
    reread = list(csv.reader(io.StringIO((out / 'processed-fit.csv').read_text(encoding='utf-8-sig'))))
    assert len(reread) == 13 and all(len(r) == 26 for r in reread)
    assert [r[:25] for r in reread] == rows
    with (out / 'selected-fit-points.csv').open('w', encoding='utf-8-sig', newline='') as stream:
        csv.writer(stream, lineterminator='\r\n', quoting=csv.QUOTE_ALL).writerows(
            [['record_id', 'mode', 'x_field', 'x_unit', 'x', 'y_field', 'y_unit', 'y', 'fitted_y', 'residual']] + selected)
    result = dict(source_sha256=hashlib.sha256(raw).hexdigest(), source_bytes=len(raw),
                  raw_rows=12, raw_columns=25, processed_rows=12, processed_columns=26,
                  original_cells_retained=300, fits=reports,
                  scope='Only actual downloaded deterministic steady trial rows, no time series or measured-apparatus data')
    (out / 'processed-fit.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    fig.savefig(out / 'processed-fit.png', dpi=150)
    plt.close(fig)
    assert source.read_bytes() == raw
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    main(args.source, args.out)
