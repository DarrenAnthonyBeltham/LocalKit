export type UnitCategoryId =
  | 'length'
  | 'mass'
  | 'temperature'
  | 'area'
  | 'volume'
  | 'cooking'
  | 'data-si'
  | 'data-iec'
  | 'speed'
  | 'time'
  | 'pressure'
  | 'energy'
  | 'angle';

export interface UnitDefinition {
  id: string;
  label: string;
  symbol: string;
  factor: number;
}

export interface UnitCategorySpec {
  id: UnitCategoryId;
  label: string;
  note?: string;
  units: readonly UnitDefinition[];
}

export const UNIT_CATEGORIES: readonly UnitCategorySpec[] = [
  {
    id: 'length',
    label: 'Length',
    units: [
      { id: 'mm', label: 'Millimeter', symbol: 'mm', factor: 0.001 },
      { id: 'cm', label: 'Centimeter', symbol: 'cm', factor: 0.01 },
      { id: 'm', label: 'Meter', symbol: 'm', factor: 1 },
      { id: 'km', label: 'Kilometer', symbol: 'km', factor: 1000 },
      { id: 'in', label: 'Inch', symbol: 'in', factor: 0.0254 },
      { id: 'ft', label: 'Foot', symbol: 'ft', factor: 0.3048 },
      { id: 'yd', label: 'Yard', symbol: 'yd', factor: 0.9144 },
      { id: 'mi', label: 'Mile', symbol: 'mi', factor: 1609.344 },
      { id: 'nmi', label: 'Nautical Mile', symbol: 'nmi', factor: 1852 },
    ],
  },
  {
    id: 'mass',
    label: 'Mass',
    units: [
      { id: 'mg', label: 'Milligram', symbol: 'mg', factor: 0.000001 },
      { id: 'g', label: 'Gram', symbol: 'g', factor: 0.001 },
      { id: 'kg', label: 'Kilogram', symbol: 'kg', factor: 1 },
      { id: 't', label: 'Metric Tonne', symbol: 't', factor: 1000 },
      { id: 'oz', label: 'Ounce', symbol: 'oz', factor: 0.028349523125 },
      { id: 'lb', label: 'Pound', symbol: 'lb', factor: 0.45359237 },
      { id: 'st', label: 'Stone', symbol: 'st', factor: 6.35029318 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    units: [
      { id: 'c', label: 'Celsius', symbol: '°C', factor: 1 },
      { id: 'f', label: 'Fahrenheit', symbol: '°F', factor: 1 },
      { id: 'k', label: 'Kelvin', symbol: 'K', factor: 1 },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    units: [
      { id: 'cm2', label: 'Square cm', symbol: 'cm²', factor: 0.0001 },
      { id: 'm2', label: 'Square m', symbol: 'm²', factor: 1 },
      { id: 'ha', label: 'Hectare', symbol: 'ha', factor: 10000 },
      { id: 'km2', label: 'Square km', symbol: 'km²', factor: 1000000 },
      { id: 'in2', label: 'Square in', symbol: 'in²', factor: 0.00064516 },
      { id: 'ft2', label: 'Square ft', symbol: 'ft²', factor: 0.09290304 },
      { id: 'ac', label: 'Acre', symbol: 'ac', factor: 4046.8564224 },
      { id: 'mi2', label: 'Square mi', symbol: 'mi²', factor: 2589988.110336 },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    units: [
      { id: 'ml', label: 'Milliliter', symbol: 'mL', factor: 0.001 },
      { id: 'l', label: 'Liter', symbol: 'L', factor: 1 },
      { id: 'm3', label: 'Cubic Meter', symbol: 'm³', factor: 1000 },
      { id: 'us_floz', label: 'US Fluid Ounce', symbol: 'fl oz', factor: 0.0295735295625 },
      { id: 'us_pt', label: 'US Pint', symbol: 'pt', factor: 0.473176473 },
      { id: 'us_qt', label: 'US Quart', symbol: 'qt', factor: 0.946352946 },
      { id: 'us_gal', label: 'US Gallon', symbol: 'gal', factor: 3.785411784 },
      { id: 'imp_gal', label: 'Imperial Gallon', symbol: 'imp gal', factor: 4.54609 },
    ],
  },
  {
    id: 'cooking',
    label: 'Cooking',
    note: 'Uses US customary cup (236.588 mL) vs. Metric cup (250 mL).',
    units: [
      { id: 'ml', label: 'Milliliter', symbol: 'mL', factor: 1 },
      { id: 'tsp', label: 'US Teaspoon', symbol: 'tsp', factor: 4.92892159375 },
      { id: 'tbsp', label: 'US Tablespoon', symbol: 'tbsp', factor: 14.78676478125 },
      { id: 'floz', label: 'US Fluid Ounce', symbol: 'fl oz', factor: 29.5735295625 },
      { id: 'us_cup', label: 'US Cup', symbol: 'US cup', factor: 236.5882365 },
      { id: 'metric_cup', label: 'Metric Cup', symbol: 'm cup', factor: 250 },
      { id: 'l', label: 'Liter', symbol: 'L', factor: 1000 },
    ],
  },
  {
    id: 'data-si',
    label: 'Data (SI)',
    note: 'Decimal base-1000 units (storage drives & networks).',
    units: [
      { id: 'b', label: 'Byte', symbol: 'B', factor: 1 },
      { id: 'kb', label: 'Kilobyte', symbol: 'KB', factor: 1e3 },
      { id: 'mb', label: 'Megabyte', symbol: 'MB', factor: 1e6 },
      { id: 'gb', label: 'Gigabyte', symbol: 'GB', factor: 1e9 },
      { id: 'tb', label: 'Terabyte', symbol: 'TB', factor: 1e12 },
      { id: 'pb', label: 'Petabyte', symbol: 'PB', factor: 1e15 },
    ],
  },
  {
    id: 'data-iec',
    label: 'Data (IEC)',
    note: 'Binary base-1024 units (operating systems & RAM).',
    units: [
      { id: 'b', label: 'Byte', symbol: 'B', factor: 1 },
      { id: 'kib', label: 'Kibibyte', symbol: 'KiB', factor: 1024 },
      { id: 'mib', label: 'Mebibyte', symbol: 'MiB', factor: 1024 ** 2 },
      { id: 'gib', label: 'Gibibyte', symbol: 'GiB', factor: 1024 ** 3 },
      { id: 'tib', label: 'Tebibyte', symbol: 'TiB', factor: 1024 ** 4 },
      { id: 'pib', label: 'Pebibyte', symbol: 'PiB', factor: 1024 ** 5 },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    units: [
      { id: 'ms', label: 'Meters/sec', symbol: 'm/s', factor: 1 },
      { id: 'kmh', label: 'Kilometers/hr', symbol: 'km/h', factor: 1 / 3.6 },
      { id: 'mph', label: 'Miles/hr', symbol: 'mph', factor: 0.44704 },
      { id: 'knot', label: 'Knot', symbol: 'kn', factor: 1852 / 3600 },
      { id: 'fts', label: 'Feet/sec', symbol: 'ft/s', factor: 0.3048 },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    units: [
      { id: 'ms', label: 'Millisecond', symbol: 'ms', factor: 0.001 },
      { id: 's', label: 'Second', symbol: 's', factor: 1 },
      { id: 'min', label: 'Minute', symbol: 'min', factor: 60 },
      { id: 'h', label: 'Hour', symbol: 'h', factor: 3600 },
      { id: 'd', label: 'Day', symbol: 'd', factor: 86400 },
      { id: 'wk', label: 'Week', symbol: 'wk', factor: 604800 },
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure',
    units: [
      { id: 'pa', label: 'Pascal', symbol: 'Pa', factor: 1 },
      { id: 'kpa', label: 'Kilopascal', symbol: 'kPa', factor: 1000 },
      { id: 'bar', label: 'Bar', symbol: 'bar', factor: 100000 },
      { id: 'psi', label: 'PSI', symbol: 'psi', factor: 6894.757293168 },
      { id: 'atm', label: 'Atmosphere', symbol: 'atm', factor: 101325 },
      { id: 'mmhg', label: 'mmHg', symbol: 'mmHg', factor: 133.322387415 },
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    units: [
      { id: 'j', label: 'Joule', symbol: 'J', factor: 1 },
      { id: 'kj', label: 'Kilojoule', symbol: 'kJ', factor: 1000 },
      { id: 'cal', label: 'Calorie (small)', symbol: 'cal', factor: 4.184 },
      { id: 'kcal', label: 'Kilocalorie', symbol: 'kcal', factor: 4184 },
      { id: 'wh', label: 'Watt-hour', symbol: 'Wh', factor: 3600 },
      { id: 'kwh', label: 'Kilowatt-hour', symbol: 'kWh', factor: 3600000 },
      { id: 'btu', label: 'BTU', symbol: 'BTU', factor: 1055.05585262 },
    ],
  },
  {
    id: 'angle',
    label: 'Angle',
    units: [
      { id: 'deg', label: 'Degree', symbol: '°', factor: 1 },
      { id: 'rad', label: 'Radian', symbol: 'rad', factor: 180 / Math.PI },
      { id: 'grad', label: 'Gradian', symbol: 'grad', factor: 0.9 },
      { id: 'turn', label: 'Turn', symbol: 'turn', factor: 360 },
    ],
  },
];

function tempToCelsius(value: number, fromId: string): number {
  if (fromId === 'f') return ((value - 32) * 5) / 9;
  if (fromId === 'k') return value - 273.15;
  return value;
}

function celsiusToTemp(celsius: number, toId: string): number {
  if (toId === 'f') return (celsius * 9) / 5 + 32;
  if (toId === 'k') return celsius + 273.15;
  return celsius;
}

export function normalizeNumericInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;
  const candidate =
    cleaned.includes(',') && !cleaned.includes('.')
      ? cleaned.replace(',', '.')
      : cleaned.replace(/,/g, '');
  const n = Number(candidate);
  return Number.isFinite(n) ? n : NaN;
}

export function convertUnitValue(
  categoryId: UnitCategoryId,
  value: number,
  fromUnitId: string,
  toUnitId: string
): number {
  if (!Number.isFinite(value)) return NaN;
  if (fromUnitId === toUnitId) return value;

  if (categoryId === 'temperature') {
    const c = tempToCelsius(value, fromUnitId);
    return celsiusToTemp(c, toUnitId);
  }

  const category = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return NaN;
  const from = category.units.find((u) => u.id === fromUnitId);
  const to = category.units.find((u) => u.id === toUnitId);
  if (!from || !to) return NaN;
  return (value * from.factor) / to.factor;
}

export function formatUnitOutput(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || abs < 1e-6) {
    return value.toExponential(Math.max(1, Math.min(8, precision)));
  }
  const fixed = value.toFixed(Math.max(0, Math.min(10, precision)));
  return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}
