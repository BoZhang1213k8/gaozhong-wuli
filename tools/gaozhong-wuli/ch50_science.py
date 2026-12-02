"""Main reference built before reading the independent preparation or calling the product.
Finite steady circuit teaching states only; not a measured-device/time model.
"""
from fractions import Fraction as F
import csv
import io
import math

FIELDS = ['mode', 'setting', 'R1_ohm', 'R2_state', 'R2_ohm', 'G2_S', 'U_V',
          'I0_A', 'I1_A', 'I2_A', 'I3_A', 'U1_V', 'U2_V', 'Req_ohm',
          'P1_W', 'P2_W', 'Psource_W', 'phi_high_V', 'phi_mid_V', 'phi_low_V']
COLUMNS = ['record_id'] + FIELDS + ['validity', 'reason', 'data_origin', 'scope']
SOURCE_COLUMNS = ['case_id', 'E_V', 'r_ohm', 'R1_ohm', 'R2_state', 'R2_ohm',
                  'U_V', 'I1_A', 'I2_A', 'Itotal_A', 'Req_ohm', 'data_origin', 'scope']
VALUES = {'series': [0, 2, 4, 6, 8], 'parallel': ['open', 24, 12, 6, 3]}
SEQUENCES = {'series': [0, 2, 4, 6, 8, 4], 'parallel': ['open', 24, 12, 6, 3, 12]}
SCOPE = 'steady-ideal-source; fixed-U=12V; not-apparatus'


def reference(mode, setting):
    assert mode in VALUES and setting in VALUES[mode]
    u = F(12)
    if mode == 'series':
        r1, r2 = F(4), F(setting)
        req = r1 + r2
        i0 = i1 = i2 = i3 = u / req
        u1, u2 = i0 * r1, i0 * r2
        p1, p2 = i0 * i0 * r1, i0 * i0 * r2
        state, g2, middle = 'bypassed' if r2 == 0 else 'resistor', None, u2
    else:
        r1 = F(6)
        r2 = None if setting == 'open' else F(setting)
        state = 'open' if r2 is None else 'resistor'
        g2 = F(0) if r2 is None else 1 / r2
        i1, i2 = u / r1, u * g2
        i0 = i3 = i1 + i2
        req = u / i0
        u1 = u2 = middle = u
        p1, p2 = u * i1, u * i2
    result = dict(zip(FIELDS, [mode, setting, r1, state, r2, g2, u, i0, i1, i2, i3,
                               u1, u2, req, p1, p2, u * i0, u, middle, F(0)]))
    result['validity'] = 'valid_model_state'
    return result


def numeric_match(actual, expected):
    """Nonzero uses relative1e-12; zero and null are separate exact domains."""
    if expected is None:
        return actual is None
    if expected == 0:
        return isinstance(actual, (int, float)) and not isinstance(actual, bool) and actual == 0
    return isinstance(actual, (int, float)) and not isinstance(actual, bool) and math.isfinite(actual) and abs((actual - float(expected)) / float(expected)) <= 1e-12


def validate_csv(path, reasons):
    raw = path.read_bytes()
    assert raw.startswith(b'\xef\xbb\xbf') and raw.endswith(b'\r\n')
    text = raw.decode('utf-8-sig')
    rows = list(csv.DictReader(io.StringIO(text)))
    assert text.split('\r\n')[0] == ','.join('"' + key + '"' for key in COLUMNS)
    assert len(rows) == 12
    assert list(rows[0]) == COLUMNS
    ids = set()
    checks = 0
    for row, (mode, setting) in zip(rows, [(m, s) for m in SEQUENCES for s in SEQUENCES[m]]):
        rid = row['record_id']
        assert rid and rid not in ids
        ids.add(rid)
        expected = reference(mode, setting)
        for key, value in expected.items():
            actual = row[key]
            if value is None:
                assert actual == '', (rid, key, actual)
            elif isinstance(value, F):
                assert numeric_match(float(actual), value), (rid, key, actual, str(value))
            else:
                assert actual == str(value), (rid, key, actual, str(value))
            checks += 1
        assert row['data_origin'] == 'simulated' and row['scope'] == SCOPE
        why = reasons[mode]
        # Student tests use formula-like initial reasons to exercise literal shield.
        assert row['reason'] == "'" + why
    return dict(rows=12, columns=25, reference_cells=checks, passed=True,
                scope='Actual downloaded complete steady trials, not a physics time series')


def validate_source_csv(path):
    """The separate E/r counterexample is not one of the fixed-U main trials."""
    raw = path.read_bytes()
    assert raw.startswith(b'\xef\xbb\xbf') and raw.endswith(b'\r\n')
    text = raw.decode('utf-8-sig')
    assert text.split('\r\n')[0] == ','.join('"' + k + '"' for k in SOURCE_COLUMNS)
    rows = list(csv.DictReader(io.StringIO(text)))
    assert len(rows) == 3 and list(rows[0]) == SOURCE_COLUMNS
    for j, (row, r2, req, it, u, i1, i2) in enumerate(zip(
        rows, [None, F(6), F(3)], [F(6), F(3), F(2)],
        [F(12, 7), F(3), F(4)], [F(72, 7), F(9), F(8)],
        [F(12, 7), F(3, 2), F(4, 3)], [F(0), F(3, 2), F(8, 3)]
    )):
        expected = dict(case_id='case-' + str(j + 1), E_V=F(12), r_ohm=F(1),
                        R1_ohm=F(6), R2_state='open' if r2 is None else 'resistor',
                        R2_ohm=r2, U_V=u, I1_A=i1, I2_A=i2, Itotal_A=it,
                        Req_ohm=req, data_origin='simulated',
                        scope='separate-source-condition-counterexample; not-fixed-U-trials')
        for key, value in expected.items():
            if value is None:
                assert row[key] == ''
            elif isinstance(value, F):
                assert numeric_match(float(row[key]), value), (j, key, row[key], str(value))
            else:
                assert row[key] == value
    return dict(passed=True, rows=3, columns=13, mixed_with_main_trials=False)
