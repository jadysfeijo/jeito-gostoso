import {
  collectiveToBaseUnit,
  collectiveToUnits,
  MAX_QUANTITY,
  UnitConversionError,
  unitsToBaseUnit,
} from './units';

describe('catalog unit conversion', () => {
  it('[LIB-UNITS-AC01] converts collective quantity to units and then to base units exactly', () => {
    expect(collectiveToBaseUnit(1n, 12n, 200n, 'g')).toBe(2400n);
    expect(collectiveToBaseUnit(1n, 27n, 200n, 'g')).toBe(5400n);
    expect(collectiveToBaseUnit(1n, 20n, 500n, 'ml')).toBe(10000n);
    expect(collectiveToBaseUnit(1n, 25n, 2n, 'g')).toBe(50n);
    expect(collectiveToBaseUnit(3n, 27n, undefined, 'un')).toBe(81n);
    expect(collectiveToUnits(3n, 27n)).toBe(81n);
  });

  it('[LIB-UNITS-AC02] rejects fractions, zero and negative values with domain errors', () => {
    const cases: Array<[() => unknown, string]> = [
      [() => collectiveToUnits(1.5, 12), 'FRACTION_NOT_ALLOWED'],
      [() => collectiveToUnits('1.5', 12), 'FRACTION_NOT_ALLOWED'],
      [() => collectiveToUnits(0, 12), 'ZERO_NOT_ALLOWED'],
      [() => collectiveToUnits(-1, 12), 'NEGATIVE_NOT_ALLOWED'],
      [() => unitsToBaseUnit(2, 0, 'g'), 'ZERO_NOT_ALLOWED'],
      [() => unitsToBaseUnit(2, -200, 'g'), 'NEGATIVE_NOT_ALLOWED'],
    ];
    for (const [call, code] of cases) {
      expect(call).toThrow(UnitConversionError);
      expect(call).toThrow(expect.objectContaining({ code }));
    }
  });

  it('[LIB-UNITS-AC02] rejects a collective containing fewer than two units', () => {
    expect(() => collectiveToUnits(1n, 1n)).toThrow(
      expect.objectContaining({ code: 'COLLECTIVE_TOO_SMALL' }),
    );
  });

  it('[LIB-UNITS-AC02] rejects overflow instead of rounding or wrapping', () => {
    expect(() => collectiveToUnits(MAX_QUANTITY, 2n)).toThrow(
      expect.objectContaining({ code: 'OVERFLOW' }),
    );
    expect(() => unitsToBaseUnit(MAX_QUANTITY, 2n, 'g')).toThrow(
      expect.objectContaining({ code: 'OVERFLOW' }),
    );
    expect(() => collectiveToBaseUnit(MAX_QUANTITY / 2n, 2n, 1n, 'un')).not.toThrow();
  });

  it('[LIB-UNITS-AC04] treats base unit un as one base unit per contained unit', () => {
    expect(unitsToBaseUnit(81n, undefined, 'un')).toBe(81n);
    expect(unitsToBaseUnit(81n, 1n, 'un')).toBe(81n);
    expect(() => unitsToBaseUnit(81n, 2n, 'un')).toThrow(
      expect.objectContaining({ code: 'INVALID_UNIT' }),
    );
  });
});

