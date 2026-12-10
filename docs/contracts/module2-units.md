# Module 2 — Exact unit conversion contract

This contract implements M2-R01, M2-R03 and M2-R04 for `LIB-UNITS`.

The pure functions are in `backend/src/catalog/units.ts`:

- `collectiveToUnits(collectiveQuantity, unitsPerCollective)` returns the
  contained unit count as `bigint`.
- `unitsToBaseUnit(unitQuantity, unitContent, baseUnit)` returns the quantity
  in `g`, `ml` or `un` as `bigint`.
- `collectiveToBaseUnit(...)` composes both operations without converting
  through JavaScript `number`.

All inputs must be positive integers. A collective must contain at least two
units, as required by M2-R03. Fractions, zero, negative values and values
outside PostgreSQL `BIGINT`'s positive range are rejected with
`UnitConversionError`; no input is rounded. Intermediate multiplication is
checked too, so an overflow cannot be hidden by a later conversion.

For base unit `un`, the unit presentation content is fixed at `1` by M2-R04.
The content argument may therefore be omitted or explicitly be `1`; any other
content is a domain error.

