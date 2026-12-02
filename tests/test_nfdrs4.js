const assert = require('node:assert/strict');
const nfdrs = require('../app/web/nfdrs4.js');

const base = {
  slopeClass: 1,
  wind: 5,
  fm1: 2,
  fm10: 2,
  fm100: 20,
  fm1000: 25,
  herbFM: 150,
  woodyFM: 100,
  fuelTempC: (80 - 32) / 1.8,
  gsi: 0.5,
  maxGSI: 1,
  greenupThreshold: 0.5,
  kbdi: 100,
  scm: 30,
  mxdOverride: 0
};

// Golden values are the direct browser port of the public-domain USFS
// firelab/NFDRS4 iCalcIndexes routine for the FireFamilyPlus calculator defaults.
const expected = {
  V: [50.76667427866501, 11.486259163269056, 56.33974344090526, 88.21790852302202],
  W: [13.103381252408763, 14.179781063745207, 33.29130586241527, 58.30258604595311],
  X: [36.70049865091061, 98.62135682917793, 130.479489005753, 88.21790852302202],
  Y: [3.3377994893322778, 17.691101761254007, 19.648321368952047, 29.42566266049836],
  Z: [10.464592260727091, 70.0544907767367, 62.594951870539234, 52.10234683311248]
};

for (const [fuelModel, target] of Object.entries(expected)) {
  const result = nfdrs.calculate({ ...base, fuelModel });
  [result.SC, result.ERC, result.BI, result.IC].forEach((value, i) => assert(Math.abs(value - target[i]) < 1e-10));
}

assert.throws(() => nfdrs.calculate({ ...base, fuelModel: 'Y', wind: -1 }), /Wind speed/);
assert.throws(() => nfdrs.calculate({ ...base, fuelModel: 'A' }), /Fuel model/);
const calm = nfdrs.calculate({ ...base, fuelModel: 'Y', wind: 0 });
const windy = nfdrs.calculate({ ...base, fuelModel: 'Y', wind: 20 });
assert(windy.SC > calm.SC);
assert(windy.BI > calm.BI);

console.log('NFDRS4 fuel models, calculator golden vectors, validation, and wind sensitivity: PASS');
