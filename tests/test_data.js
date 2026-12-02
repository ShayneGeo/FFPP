const assert = require('node:assert/strict');
const { aggregate } = require('../app/web/data.js');

const selected = [
  { id: '100', name: 'Alpha', weight: 1 },
  { id: '200', name: 'Bravo', weight: 3 }
];
const rows = [
  { StationId: '100', ObservationTime: '2024-07-01T13:00:00Z', NFDRType: 'F', ERC: '9' },
  { StationId: '100', ObservationTime: '2024-07-01T13:00:00Z', NFDRType: 'O', ERC: '10' },
  { StationId: '200', ObservationTime: '2024-07-01T13:00:00Z', NFDRType: 'O', ERC: '30' },
  { StationId: '100', ObservationTime: '2024-07-02T13:00:00Z', NFDRType: 'O', ERC: '20' }
];

const result = aggregate(rows, 'nfdr', selected);
assert.equal(result.rows.size, 1, 'incomplete station-days must be excluded');
const day = result.rows.get('2024-07-01');
assert(day);
assert.equal(day.type, 'O', 'observations must take precedence over forecasts');
assert.equal(day.stations, 2);
assert.equal(day.ERC, 25, '1:3 weighted SIG should equal (10 + 3*30) / 4');

console.log('Weighted complete-day SIG, observation precedence, and missing-station exclusion: PASS');
