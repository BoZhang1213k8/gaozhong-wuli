"""Process real ch60 model exports without replacing source cells.
Usage: python3 process-data.py main.csv transfer.csv NEW_OUTPUT_DIRECTORY
This is given-model arithmetic, never an independent measurement of h.
"""
import csv
import hashlib
import json
import sys
from fractions import Fraction as F
from pathlib import Path


FIELDS = ['schema_version', 'session_id', 'run_id', 'core', 'record_id', 'slot', 'first_entry_id', 'latest_entry_id', 'source_kind', 'model_schema', 'setting_name', 'setting_value', 'setting_unit', 'prediction_id', 'prediction_choice', 'prediction_reason', 'record_note', 'student_text', 'student_number', 'row_kind', 'frequency_THz', 'frequency_Hz', 'photon_count', 'window_s', 'h_J_s', 'photon_energy_J', 'total_energy_J', 'window_average_power_W', 'energy_per_count_J', 'energy_per_count_defined', 'undefined_reason', 'conditional_photon_energy_is_hypothetical']

def read_csv(path, kind, count):
    with path.open(encoding='utf-8', newline='') as stream:
        reader = csv.DictReader(stream)
        fields, rows = reader.fieldnames, list(reader)
    if fields != FIELDS or len(rows) != count:
        raise ValueError('Expected chapter60 export dimensions: ' + kind)
    if any(set(row) != set(fields) or row['schema_version'] != 'ch60.' + kind + '.v1'
           or row['row_kind'] != kind or row['source_kind'] != 'given_deterministic_model'
           or F(row['window_s']) != 1 for row in rows):
        raise ValueError('Not a complete chapter60 ' + kind + ' export')
    if len({r['record_id'] for r in rows}) != count:
        raise ValueError('Original record IDs must be distinct')
    for row in rows:
        if any(not row[k] for k in ['session_id', 'run_id', 'record_id', 'first_entry_id', 'latest_entry_id', 'prediction_id']):
            raise ValueError('Missing source identity')
        if row['model_schema'] != 'ch60.photon-window.v1' or row['core'] not in ['A', 'B']:
            raise ValueError('Unexpected model identity')
        if F(row['frequency_Hz']) != F(row['frequency_THz']) * 10**12:
            raise ValueError('THz to Hz mapping changed')
        key = row['core']
        name = ('frequency_THz' if key == 'A' else 'photon_count') if kind == 'main' else ('photon_count' if key == 'A' else 'frequency_THz')
        unit = 'THz' if name == 'frequency_THz' else '个（计数）'
        if row['setting_name'] != name or row['setting_unit'] != unit or F(row['setting_value']) != F(row[name]):
            raise ValueError('Changed-variable identity does not match configuration')
    return fields, rows


def fit(points, x_unit, y_unit):
    n = len(points)
    mean_x = sum(x for x, y in points) / n
    mean_y = sum(y for x, y in points) / n
    denominator = sum((x - mean_x) ** 2 for x, y in points)
    if denominator == 0:
        raise ValueError('Two distinct conditions are required')
    slope = sum((x - mean_x) * (y - mean_y) for x, y in points) / denominator
    intercept = mean_y - slope * mean_x
    return dict(slope=str(slope), free_intercept=str(intercept), x_unit=x_unit, y_unit=y_unit,
                points=[dict(x=str(x), y=str(y), fitted=str(slope*x+intercept),
                             residual=str(y-slope*x-intercept)) for x, y in points])


def write_csv(path, fields, rows):
    with path.open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    main_path, transfer_path, output = map(Path, sys.argv[1:])
    fields, rows = read_csv(main_path, 'main', 12)
    transfer_fields, transfers = read_csv(transfer_path, 'transfer', 2)
    if output.exists():
        raise ValueError('Output directory must be new; source files are never overwritten')
    groups = {key: [r for r in rows if r['core'] == key] for key in ['A', 'B']}
    if any(len(group) != 6 for group in groups.values()) or {r['core'] for r in transfers} != {'A', 'B'}:
        raise ValueError('Expected six main conditions and one transfer per core')
    if len({r['session_id'] for r in rows+transfers}) != 1 or len({r['run_id'] for r in rows+transfers}) != 1:
        raise ValueError('Do not mix sessions or runs')
    if len({r['record_id'] for r in rows+transfers}) != 14:
        raise ValueError('Do not reuse record IDs across configurations')
    for key, sequence in [('A', [200, 300, 400, 500, 600, 500]), ('B', [0, 1, 2, 4, 8, 4])]:
        for slot, (row, value) in enumerate(zip(groups[key], sequence), 1):
            if row['slot'] != str(slot) or F(row['setting_value']) != value or row['first_entry_id'] != row['record_id']:
                raise ValueError('Six-slot domain or original identity changed')
    for row in transfers:
        expected = (500, 8) if row['core'] == 'A' else (1000, 4)
        if (F(row['frequency_THz']), F(row['photon_count'])) != expected or row['slot'] != '' or row['first_entry_id'] != row['prediction_id']:
            raise ValueError('Transfer must change only its stated variable')
    if any(F(r['photon_count']) != 4 for r in groups['A']) or any(F(r['frequency_THz']) != 500 for r in groups['B']):
        raise ValueError('Fixed conditions changed')
    zeros = [r for r in groups['B'] if F(r['photon_count']) == 0]
    if len(zeros) != 1 or any(F(r['total_energy_J']) != 0 or F(r['window_average_power_W']) != 0
                            or r['energy_per_count_J'] != '' or r['energy_per_count_defined'] != 'false'
                            or r['undefined_reason'] != 'no_photons_in_window'
                            or r['conditional_photon_energy_is_hypothetical'] != 'true'
                            or F(r['photon_energy_J']) <= 0 for r in zeros):
        raise ValueError('N=0 must retain a hypothetical single value and undefined actual E/N')
    fits = {'A': fit([(F(r['frequency_Hz']), F(r['photon_energy_J'])) for r in groups['A']], 'Hz', 'J'),
            'B': fit([(F(r['photon_count']), F(r['total_energy_J'])) for r in groups['B']], 'count', 'J')}
    fits['A']['h_from_given_model_slope_J_s'] = fits['A']['slope']
    fits['B']['conditional_epsilon_from_given_model_slope_J'] = fits['B']['slope']
    derived = ['analysis_x_fraction', 'analysis_y_fraction', 'fitted_y_fraction', 'residual_fraction']
    indices = {'A': 0, 'B': 0}
    augmented = []
    for row in rows:
        key = row['core']
        point = fits[key]['points'][indices[key]]
        indices[key] += 1
        augmented.append({**row, **dict(zip(derived, [point['x'], point['y'], point['fitted'], point['residual']]))})
    if any(r[k] != a[k] for r, a in zip(rows, augmented) for k in fields):
        raise AssertionError('Original cells changed')
    output.mkdir(parents=True)
    write_csv(output/'processed-main.csv', fields+derived, augmented)
    write_csv(output/'processed-transfer.csv', transfer_fields, transfers)
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    report = dict(our_score=None, formal_acceptance=False, source='actual_given_model_exports_not_measurements',
                  main_input_sha256=sha(main_path), transfer_input_sha256=sha(transfer_path),
                  processor_sha256=sha(Path(__file__)), original_main_cells=384, original_transfer_cells=64,
                  original_cells_preserved=448, fits=fits, derived_main_columns=derived,
                  limits=['Course h=6.63e-34 J s is approximate, not exact SI.',
                          'Given model, not measured h, blackbody spectrum or photoelectric current.',
                          'Keep actual CSV decimal effects, free intercept and every nonzero residual.',
                          'N=0 participates in E-N line, never calculate actual 0/0.',
                          'Independent configurations, not motion time series; average power is not instantaneous.'])
    (output/'analysis.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps({k: v for k, v in report.items() if k != 'fits'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
