import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBalances, emptyState, expenseShares, parseAmount, splitCents, validateState } from '../public/domain.js';
import { loadState, saveState, STORAGE_KEY } from '../public/storage.js';

const people = ['Alex', 'Blair', 'Casey', 'Drew'].map((name, index) => ({ id: `p${index}`, name }));
function trip() {
  return {
    id: 'trip', name: 'Fictional cabin weekend', currency: 'EUR', people: structuredClone(people),
    expenses: [
      { id: 'lodging', description: 'Lodging', cents: 24000, paidBy: 'p0', participantIds: ['p0', 'p1', 'p2', 'p3'] },
      { id: 'taxi', description: 'Taxi', cents: 3000, paidBy: 'p1', participantIds: ['p1', 'p2'] },
    ],
  };
}

test('decimal input is converted directly to integer cents', () => {
  for (const [input, expected] of [['0.01', 1], ['0.29', 29], ['1.1', 110], ['12', 1200], [' 12.50 ', 1250], ['10000000.00', 1_000_000_000]]) {
    assert.equal(parseAmount(input), expected);
  }
});

test('invalid, negative, zero, excessive, or ambiguous amounts are rejected', () => {
  for (const input of ['', '0', '0.00', '-2', 'NaN', 'Infinity', '1e3', '.50', '1.', '2.345', '12,50', '10000000.01', '999999999999999999', 42]) {
    assert.throws(() => parseAmount(input));
  }
});

test('rounding divides 10.00 three ways into 3.34, 3.33, 3.33', () => {
  assert.deepEqual(splitCents(1000, ['a', 'b', 'c']), [
    { personId: 'a', cents: 334 }, { personId: 'b', cents: 333 }, { personId: 'c', cents: 333 },
  ]);
});

test('amounts smaller than participant count preserve every cent', () => {
  assert.deepEqual(splitCents(2, ['a', 'b', 'c', 'd']).map(share => share.cents), [1, 1, 0, 0]);
  assert.deepEqual(splitCents(1, ['a']).map(share => share.cents), [1]);
});

test('many allocations conserve cents and shares differ by at most one cent', () => {
  for (let count = 1; count <= 100; count++) {
    const ids = Array.from({ length: count }, (_, index) => String(index));
    for (const cents of [1, 2, 29, 100, 1000, 1001, 999999999, 1000000000]) {
      const shares = splitCents(cents, ids).map(share => share.cents);
      assert.equal(shares.reduce((total, share) => total + share, 0), cents);
      assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
      assert.ok(shares.every(Number.isSafeInteger));
    }
  }
});

test('invalid allocation inputs fail rather than losing cents', () => {
  for (const cents of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) assert.throws(() => splitCents(cents, ['a']));
  for (const ids of [[], ['a', 'a'], null]) assert.throws(() => splitCents(100, ids));
});

test('four-person lodging and two-person taxi produce the expected ledger', () => {
  const balances = calculateBalances(trip());
  assert.deepEqual(balances.map(person => person.net), [18000, -4500, -7500, -6000]);
  assert.equal(balances.reduce((sum, person) => sum + person.net, 0), 0);
  assert.deepEqual(balances[1].items.map(item => [item.description, item.paid, item.share, item.net]), [
    ['Lodging', 0, 6000, -6000], ['Taxi', 3000, 1500, 1500],
  ]);
  assert.equal(balances[3].items.length, 1);
});

test('payer can be excluded and selection order does not change rounding', () => {
  const data = trip();
  data.expenses = [{ id: 'snack', description: 'Snacks', cents: 101, paidBy: 'p3', participantIds: ['p2', 'p0', 'p1'] }];
  assert.deepEqual(expenseShares(data, data.expenses[0]).map(item => item.cents), [34, 34, 33]);
  const balances = calculateBalances(data);
  assert.deepEqual(balances.map(person => person.net), [-34, -34, -33, 101]);
  assert.deepEqual(balances[3].items[0], { expenseId: 'snack', description: 'Snacks', paid: 101, share: 0, net: 101 });
});

test('state survives serialization and reopening with identical balances', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.deepEqual(loadState(storage), emptyState());
  const data = { version: 1, currentTripId: 'trip', trips: [trip()] };
  saveState(storage, data);
  const reopened = loadState(storage);
  assert.deepEqual(reopened, data);
  assert.deepEqual(calculateBalances(reopened.trips[0]), calculateBalances(data.trips[0]));
});

test('unreadable saved data is rejected without overwriting it', () => {
  for (const raw of ['{broken', '{"version":2,"trips":[]}', JSON.stringify({ version: 1, currentTripId: 'missing', trips: [] })]) {
    let writes = 0;
    const storage = { getItem: () => raw, setItem: () => { writes++; } };
    assert.throws(() => loadState(storage));
    assert.equal(writes, 0);
  }
});

test('storage failures propagate so unsaved edits cannot be accepted', () => {
  const storage = { setItem: () => { throw new Error('Storage quota exceeded'); } };
  assert.throws(() => saveState(storage, emptyState()), /Storage quota exceeded/);
});

test('invalid membership, duplicates, and refunds cannot enter saved state', () => {
  const mutations = [
    data => { data.people.push({ id: 'p0', name: 'Extra' }); },
    data => { data.people.push({ id: 'extra', name: 'alex' }); },
    data => { data.expenses[0].paidBy = 'outsider'; },
    data => { data.expenses[0].participantIds = ['outsider']; },
    data => { data.expenses[0].participantIds = []; },
    data => { data.expenses[0].participantIds = ['p0', 'p0']; },
    data => { data.expenses[0].cents = -100; },
    data => { data.expenses[0].cents = 1.5; },
    data => { data.currency = 'XYZ'; },
  ];
  for (const mutate of mutations) {
    const data = trip();
    mutate(data);
    assert.throws(() => validateState({ version: 1, currentTripId: 'trip', trips: [data] }));
  }
  assert.equal(STORAGE_KEY, 'splittrail.v1');
});
