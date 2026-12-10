export const CURRENCIES = ['EUR', 'USD', 'GBP'];
export const MAX_CENTS = 1_000_000_000;

export function requiredText(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) {
    throw new Error(`${label} must contain 1–80 characters.`);
  }
  return value.trim();
}

export function parseAmount(value) {
  if (typeof value !== 'string' || !/^\d{1,8}(\.\d{1,2})?$/.test(value.trim())) {
    throw new Error('Enter a positive amount with at most two decimal places (for example, 12.50).');
  }
  const [whole, fraction = ''] = value.trim().split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents < 1 || cents > MAX_CENTS) throw new Error('Amount must be between 0.01 and 10,000,000.00.');
  return cents;
}

export function splitCents(cents, participantIds) {
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > MAX_CENTS) throw new Error('Invalid amount in cents.');
  if (!Array.isArray(participantIds) || !participantIds.length || new Set(participantIds).size !== participantIds.length) {
    throw new Error('Select at least one person, with no duplicates.');
  }
  const base = Math.floor(cents / participantIds.length);
  const remainder = cents % participantIds.length;
  return participantIds.map((personId, index) => ({ personId, cents: base + (index < remainder ? 1 : 0) }));
}

export function validateTrip(trip) {
  if (!trip || typeof trip.id !== 'string' || !trip.id) throw new Error('Invalid trip.');
  requiredText(trip.name, 'Trip name');
  if (!CURRENCIES.includes(trip.currency)) throw new Error('Unsupported currency.');
  if (!Array.isArray(trip.people) || trip.people.length > 100 || !Array.isArray(trip.expenses) || trip.expenses.length > 1000) throw new Error('Invalid trip records.');
  const people = new Set();
  const names = new Set();
  for (const person of trip.people) {
    if (!person || typeof person.id !== 'string' || !person.id || people.has(person.id)) throw new Error('Invalid person.');
    const name = requiredText(person.name, 'Person name').toLowerCase();
    if (names.has(name)) throw new Error('Each person needs a different name.');
    people.add(person.id);
    names.add(name);
  }
  const expenseIds = new Set();
  for (const expense of trip.expenses) {
    if (!expense || typeof expense.id !== 'string' || !expense.id || expenseIds.has(expense.id)) throw new Error('Invalid expense.');
    expenseIds.add(expense.id);
    requiredText(expense.description, 'Expense description');
    if (!people.has(expense.paidBy)) throw new Error('Choose a payer from this trip.');
    splitCents(expense.cents, expense.participantIds);
    if (!expense.participantIds.every(id => people.has(id))) throw new Error('Choose participants from this trip.');
  }
  return trip;
}

export function expenseShares(trip, expense) {
  // Persisted selection order never changes who receives a rounding cent.
  return splitCents(expense.cents, trip.people.filter(person => expense.participantIds.includes(person.id)).map(person => person.id));
}

export function calculateBalances(trip) {
  validateTrip(trip);
  return trip.people.map(person => {
    const items = trip.expenses.flatMap(expense => {
      const share = expenseShares(trip, expense).find(item => item.personId === person.id)?.cents ?? 0;
      const paid = expense.paidBy === person.id ? expense.cents : 0;
      if (!paid && !expense.participantIds.includes(person.id)) return [];
      return [{ expenseId: expense.id, description: expense.description, paid, share, net: paid - share }];
    });
    const paid = items.reduce((sum, item) => sum + item.paid, 0);
    const share = items.reduce((sum, item) => sum + item.share, 0);
    return { personId: person.id, name: person.name, paid, share, net: paid - share, items };
  });
}

export function emptyState() {
  return { version: 1, currentTripId: null, trips: [] };
}

export function validateState(state) {
  if (!state || state.version !== 1 || !Array.isArray(state.trips) || state.trips.length > 100) throw new Error('Invalid saved data.');
  const ids = new Set();
  for (const trip of state.trips) {
    validateTrip(trip);
    if (ids.has(trip.id)) throw new Error('Duplicate trip.');
    ids.add(trip.id);
  }
  if (state.currentTripId !== null && !ids.has(state.currentTripId)) throw new Error('Invalid selected trip.');
  return state;
}
