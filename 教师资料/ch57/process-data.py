"""Process actual CH57 model CSV; standard library only, not an experiment.
Usage: python3 process-data.py MAIN.csv NEW_OUTPUT_DIRECTORY
"""
import csv
import hashlib
import json
import sys
from fractions import Fraction
from html import escape
from pathlib import Path


def fit(rows, x_field, y_field):
    x = [Fraction(r[x_field]) for r in rows]
    y = [Fraction(r[y_field]) for r in rows]
    n = len(x)
    denominator = n * sum(v * v for v in x) - sum(x) ** 2
    if denominator == 0:
        raise ValueError('A free-intercept fit requires distinct x values')
    slope = (n * sum(a * b for a, b in zip(x, y)) - sum(x) * sum(y)) / denominator
    intercept = (sum(y) - slope * sum(x)) / n
    points = [{'record_id': r['record_id'], 'x': str(a), 'y': str(b),
               'fitted': str(slope * a + intercept), 'residual': str(b - slope * a - intercept)}
              for r, a, b in zip(rows, x, y)]
    return {'x_field': x_field, 'y_field': y_field, 'slope': str(slope),
            'free_intercept': str(intercept), 'points': points}


def chart(rows, key, x_field, y_field):
    A = key == 'A'
    xmax, ymax = (4, .4) if A else (1, .01)
    items = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 420" role="img" aria-label="' + key + ' model conditions">',
             '<path d="M90 50V340H640" fill="none" stroke="#263731"/>',
             '<text x="70" y="30">' + ('Fy / N' if A else 'Φ / Wb') + '</text>',
             '<text x="540" y="395">' + ('I / A' if A else 'cosθ / 1') + '</text>']
    for value in [-xmax, 0, xmax]:
        xx = 90 + (value + xmax) / (2 * xmax) * 550
        items.append(f'<text x="{xx-9}" y="370">{value}</text><path d="M{xx} 50V340" stroke="#ddd"/>')
    for value in [-ymax, 0, ymax]:
        yy = 340 - (value + ymax) / (2 * ymax) * 290
        items.append(f'<text x="25" y="{yy+5}">{value}</text><path d="M90 {yy}H640" stroke="#ddd"/>')
    for row in rows:
        x, y = float(Fraction(row[x_field])), float(Fraction(row[y_field]))
        xx, yy = 90 + (x + xmax) / (2 * xmax) * 550, 340 - (y + ymax) / (2 * ymax) * 290
        record = escape(row['record_id'], quote=True)
        items.append(f'<circle cx="{xx}" cy="{yy}" r="5" fill="#2f6fd0" data-record-id="{record}"><title>{record}</title></circle>')
    items.append('</svg>')
    return ''.join(items)


def main():
    source, output = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
    with source.open(encoding='utf-8', newline='') as stream:
        reader = csv.DictReader(stream)
        fields = reader.fieldnames
        rows = list(reader)
    if len(rows) != 12 or any(r['schema_version'] != 'ch57.main.v1' for r in rows):
        raise ValueError('Expected twelve chapter-57 model rows')
    if len({r['record_id'] for r in rows}) != 12:
        raise ValueError('Original record IDs must be distinct')
    output.mkdir(parents=True, exist_ok=False)
    results = {}
    augmented = []
    for key, sequence, x_field, y_field in [
            ('A', [1, 2, 4, 0, -2, 2], 'current_A', 'force_By_N'),
            ('B', [0, 60, 90, 120, 180, 60], 'cos_theta', 'flux_Wb')]:
        group = [r for r in rows if r['core'] == key]
        if [Fraction(r['setting_value']) for r in group] != list(map(Fraction, sequence)):
            raise ValueError('Unexpected manual condition sequence')
        if any(r['source_kind'] != 'given_deterministic_model' for r in group):
            raise ValueError('Do not relabel real measurements as model data')
        result = fit(group, x_field, y_field)
        result.update({'x_quantity': 'I / A' if key == 'A' else 'cosθ / 1',
                       'y_quantity': 'Fy / N' if key == 'A' else 'Φ / Wb',
                       'slope_unit': 'N/A' if key == 'A' else 'Wb',
                       'intercept_unit': 'N' if key == 'A' else 'Wb'})
        if key == 'A':
            result['B_from_slope_T'] = str(-Fraction(result['slope']) / Fraction('0.20'))
        results[key] = result
        for row, point in zip(group, result['points']):
            augmented.append({**row, 'fit_x': point['x'], 'fit_y': point['y'],
                              'fitted_y': point['fitted'], 'residual_y': point['residual']})
        (output / f'{key}-model-points.svg').write_text(chart(group, key, x_field, y_field), encoding='utf-8')
    with (output / 'processed-main.csv').open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields + ['fit_x', 'fit_y', 'fitted_y', 'residual_y'])
        writer.writeheader()
        writer.writerows(augmented)
    report = {'our_score': None, 'input_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
              'rows': 12, 'original_columns': len(fields), 'fits': results,
              'zero_truth_comparison': 'absolute residual; no invented relative percentage',
              'limits': ['Given same-source model processing, not experimental validation.',
                         'Retain duplicate conditions/IDs and all original text cells; do not fit student errors as program values.',
                         'No motion or induced-current time sequence is inferred.']}
    (output / 'analysis.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False))


if __name__ == '__main__':
    main()
