/**
 * Exact quantity conversion for catalog presentations.
 *
 * Quantities are intentionally kept as bigint all the way through the
 * conversion. The upper bound matches PostgreSQL BIGINT, which is the
 * persisted quantity type defined by M2-R01.
 */

export type BaseUnit = 'g' | 'ml' | 'un';
export type IntegerInput = bigint | number | string;

export const MAX_QUANTITY = 9_223_372_036_854_775_807n;

export type UnitConversionErrorCode =
  | 'INVALID_UNIT'
  | 'INVALID_INTEGER'
  | 'COLLECTIVE_TOO_SMALL'
  | 'FRACTION_NOT_ALLOWED'
  | 'ZERO_NOT_ALLOWED'
  | 'NEGATIVE_NOT_ALLOWED'
  | 'OVERFLOW';

/** A business-rule failure, safe for callers to distinguish from defects. */
export class UnitConversionError extends Error {
  public readonly code: UnitConversionErrorCode;

  constructor(
    code: UnitConversionErrorCode,
    message: string,
  ) {
    super(message);
    this.code = code;
    this.name = 'UnitConversionError';
  }
}

function invalidInteger(name: string): never {
  throw new UnitConversionError('INVALID_INTEGER', `${name} must be an integer`);
}

function toBigInt(value: IntegerInput, name: string): bigint {
  if (typeof value === 'bigint') return value;

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new UnitConversionError('OVERFLOW', `${name} is outside the supported range`);
    }
    if (!Number.isInteger(value)) {
      throw new UnitConversionError('FRACTION_NOT_ALLOWED', `${name} must not be fractional`);
    }
    if (!Number.isSafeInteger(value)) {
      throw new UnitConversionError('OVERFLOW', `${name} cannot be represented exactly`);
    }
    return BigInt(value);
  }

  // Keep the runtime boundary explicit as these functions can be called from
  // decoded request data despite the narrower TypeScript signature. A value
  // such as null must be a domain error, not the TypeError produced by RegExp
  // or BigInt when it is coerced implicitly.
  if (typeof value !== 'string') {
    invalidInteger(name);
  }

  if (!/^[+-]?\d+$/.test(value)) {
    if (/^[+-]?\d+\.\d+$/.test(value)) {
      throw new UnitConversionError('FRACTION_NOT_ALLOWED', `${name} must not be fractional`);
    }
    invalidInteger(name);
  }

  try {
    return BigInt(value);
  } catch {
    invalidInteger(name);
  }
}

function positiveInteger(value: IntegerInput, name: string): bigint {
  const integer = toBigInt(value, name);
  if (integer === 0n) {
    throw new UnitConversionError('ZERO_NOT_ALLOWED', `${name} must be greater than zero`);
  }
  if (integer < 0n) {
    throw new UnitConversionError('NEGATIVE_NOT_ALLOWED', `${name} must not be negative`);
  }
  if (integer > MAX_QUANTITY) {
    throw new UnitConversionError('OVERFLOW', `${name} exceeds BIGINT range`);
  }
  return integer;
}

function checkedMultiply(left: bigint, right: bigint): bigint {
  const result = left * right;
  if (result > MAX_QUANTITY) {
    throw new UnitConversionError('OVERFLOW', 'converted quantity exceeds BIGINT range');
  }
  return result;
}

function assertBaseUnit(baseUnit: string): asserts baseUnit is BaseUnit {
  if (baseUnit !== 'g' && baseUnit !== 'ml' && baseUnit !== 'un') {
    throw new UnitConversionError('INVALID_UNIT', `unsupported base unit: ${baseUnit}`);
  }
}

/** Converts a positive count of collective packages into contained units. */
export function collectiveToUnits(
  collectiveQuantity: IntegerInput,
  unitsPerCollective: IntegerInput,
): bigint {
  const units = positiveInteger(unitsPerCollective, 'units per collective');
  if (units < 2n) {
    throw new UnitConversionError(
      'COLLECTIVE_TOO_SMALL',
      'a collective must contain at least two units',
    );
  }
  return checkedMultiply(
    positiveInteger(collectiveQuantity, 'collective quantity'),
    units,
  );
}

/** Converts contained unit count into the product's base-unit quantity. */
export function unitsToBaseUnit(
  unitQuantity: IntegerInput,
  unitContent: IntegerInput | undefined,
  baseUnit: BaseUnit,
): bigint {
  assertBaseUnit(baseUnit);
  const units = positiveInteger(unitQuantity, 'unit quantity');

  // M2-R04: a product measured in "un" has exactly one base unit per unit
  // presentation. No caller-supplied content may change that invariant.
  if (baseUnit === 'un') {
    if (unitContent !== undefined && positiveInteger(unitContent, 'unit content') !== 1n) {
      throw new UnitConversionError('INVALID_UNIT', 'base unit "un" requires unit content 1');
    }
    return units;
  }

  if (unitContent === undefined) {
    throw new UnitConversionError('INVALID_INTEGER', 'unit content is required for g and ml');
  }
  return checkedMultiply(units, positiveInteger(unitContent, 'unit content'));
}

/** Converts collective packages directly to the product's base-unit quantity. */
export function collectiveToBaseUnit(
  collectiveQuantity: IntegerInput,
  unitsPerCollective: IntegerInput,
  unitContent: IntegerInput | undefined,
  baseUnit: BaseUnit,
): bigint {
  return unitsToBaseUnit(
    collectiveToUnits(collectiveQuantity, unitsPerCollective),
    unitContent,
    baseUnit,
  );
}

