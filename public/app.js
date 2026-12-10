import { calculateBalances, CURRENCIES, emptyState, expenseShares, parseAmount, requiredText } from './domain.js';
import { loadState, saveState } from './storage.js';

const $ = selector => document.querySelector(selector);
const uid = () => crypto.randomUUID();
let state = emptyState();
let storageAvailable = true;

function node(tag, className = '', text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function money(cents, currency) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(cents / 100);
}

function announce(message, error = false) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.className = error ? 'notice error' : 'notice';
  notice.hidden = false;
  if (error) notice.focus();
}

function change(update, message) {
  try {
    if (!storageAvailable) throw new Error('Saved data could not be opened. Changes are disabled to protect it. Check this browser’s storage settings and reload.');
    const next = structuredClone(state);
    update(next);
    saveState(localStorage, next);
    state = next;
    render();
    if (message) announce(message);
    return true;
  } catch (error) {
    announce(`Could not save: ${error.message} No changes were made.`, true);
    return false;
  }
}

function activeTrip() {
  return state.trips.find(trip => trip.id === state.currentTripId);
}

function render() {
  const list = $('#trip-list');
  list.replaceChildren();
  for (const trip of state.trips) {
    const button = node('button', `trip-link${trip.id === state.currentTripId ? ' selected' : ''}`);
    button.append(node('span', 'trip-icon', '⌁'), node('span', '', trip.name));
    if (trip.id === state.currentTripId) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => change(next => { next.currentTripId = trip.id; }));
    list.append(button);
  }
  if (!state.trips.length) list.append(node('p', 'muted small', 'Your next adventure starts here.'));
  const trip = activeTrip();
  $('#welcome').hidden = Boolean(trip);
  $('#trip-view').hidden = !trip;
  if (trip) renderTrip(trip);
}

function metric(value, label) {
  const result = node('div', 'metric');
  result.append(node('span', 'metric-label', label), node('strong', '', value));
  return result;
}

function renderTrip(trip) {
  const view = $('#trip-view');
  view.replaceChildren();
  const header = node('header', 'trip-header');
  const heading = node('div');
  heading.append(node('div', 'eyebrow', 'THE ADVENTURE, ALL ACCOUNTED FOR'), node('h1', '', trip.name));
  header.append(heading, node('span', 'currency-pill', `${trip.currency} · One shared currency`));
  const metrics = node('section', 'metrics');
  metrics.setAttribute('aria-label', 'Trip summary');
  metrics.append(
    metric(money(trip.expenses.reduce((total, expense) => total + expense.cents, 0), trip.currency), 'TOTAL SPENT'),
    metric(String(trip.expenses.length), 'EXPENSES RECORDED'),
    metric(String(trip.people.length), 'PEOPLE ON THIS TRIP'),
  );
  const grid = node('div', 'workspace-grid');
  const left = node('div', 'entry-column');
  left.append(peoplePanel(trip), expensePanel(trip));
  const right = node('div', 'results-column');
  right.append(balancePanel(trip), historyPanel(trip));
  grid.append(left, right);
  view.append(header, metrics, grid, node('p', 'footer-note', 'Made for shared adventures. Every amount is calculated in integer cents.'));
}

function peoplePanel(trip) {
  const panel = node('section', 'panel');
  panel.append(node('div', 'eyebrow', 'YOUR CREW'), node('h2', '', 'Who’s coming?'));
  const people = node('ul', 'people');
  for (const [index, person] of trip.people.entries()) {
    const row = node('li');
    row.append(node('span', `avatar tone-${index % 4}`, person.name.slice(0, 1).toUpperCase()), node('span', '', person.name));
    people.append(row);
  }
  panel.append(people);
  if (!trip.people.length) panel.append(node('p', 'muted', 'Add everyone who might pay or share an expense.'));
  const form = node('form', 'add-person-form');
  form.id = 'add-person-form';
  const label = node('label', '', 'Person’s name');
  label.htmlFor = 'person-name';
  const input = node('input');
  input.id = 'person-name';
  input.name = 'name';
  input.placeholder = 'e.g. Alex';
  input.maxLength = 80;
  input.required = true;
  const button = node('button', 'button secondary', 'Add person');
  button.type = 'submit';
  form.append(label, input, button);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = input.value;
    if (change(next => {
      const current = next.trips.find(item => item.id === trip.id);
      current.people.push({ id: uid(), name: requiredText(name, 'Person name') });
    }, `${name.trim()} added to the trip.`)) $('#person-name').focus();
  });
  panel.append(form);
  return panel;
}

function expensePanel(trip) {
  const panel = node('section', 'panel');
  panel.append(node('div', 'eyebrow', 'KEEP THE TRAIL'), node('h2', '', 'Add an expense'));
  if (!trip.people.length) {
    panel.append(node('p', 'muted', 'Add at least one person to start recording expenses.'));
    return panel;
  }
  const form = node('form');
  form.id = 'expense-form';
  const descriptionLabel = node('label', '', 'What was it for?');
  descriptionLabel.htmlFor = 'expense-description';
  const description = node('input');
  Object.assign(description, { id: 'expense-description', name: 'description', placeholder: 'e.g. Cabin for the weekend', maxLength: 80, required: true });
  const fields = node('div', 'field-grid');
  const amountField = node('div');
  const amountLabel = node('label', '', `Amount (${trip.currency})`);
  amountLabel.htmlFor = 'expense-amount';
  const amount = node('input');
  Object.assign(amount, { id: 'expense-amount', name: 'amount', placeholder: '0.00', inputMode: 'decimal', required: true });
  amount.setAttribute('aria-describedby', 'amount-hint');
  amountField.append(amountLabel, amount);
  const payerField = node('div');
  const payerLabel = node('label', '', 'Paid by');
  payerLabel.htmlFor = 'expense-payer';
  const payer = node('select');
  payer.id = 'expense-payer';
  payer.name = 'paidBy';
  for (const person of trip.people) {
    const option = node('option', '', person.name);
    option.value = person.id;
    payer.append(option);
  }
  payerField.append(payerLabel, payer);
  fields.append(amountField, payerField);
  const hint = node('p', 'hint', 'Use a decimal point and up to two decimal places.');
  hint.id = 'amount-hint';
  const participants = node('fieldset');
  const legend = node('legend', '', 'Split equally between');
  participants.append(legend);
  const checkboxes = node('div', 'participant-options');
  for (const person of trip.people) {
    const label = node('label', 'participant');
    const checkbox = node('input');
    Object.assign(checkbox, { type: 'checkbox', name: 'participant', value: person.id, checked: true });
    label.append(checkbox, node('span', '', person.name));
    checkboxes.append(label);
  }
  participants.append(checkboxes);
  const preview = node('p', 'split-preview');
  preview.setAttribute('aria-live', 'polite');
  function updatePreview() {
    const selected = form.querySelectorAll('input[name="participant"]:checked').length;
    if (!selected) { preview.textContent = 'Select at least one person to share this expense.'; return; }
    try {
      const cents = parseAmount(amount.value);
      const low = Math.floor(cents / selected);
      const high = Math.ceil(cents / selected);
      preview.textContent = `${selected} ${selected === 1 ? 'person' : 'people'} · ${money(low, trip.currency)}${high !== low ? `–${money(high, trip.currency)}` : ''} each`;
    } catch { preview.textContent = `Sharing with ${selected} ${selected === 1 ? 'person' : 'people'}.`; }
  }
  const rounding = node('p', 'hint', 'Any leftover cents go to selected people in the crew order above. The payer can be outside the split.');
  const submit = node('button', 'button primary full', 'Save expense');
  submit.type = 'submit';
  form.append(descriptionLabel, description, fields, hint, participants, preview, rounding, submit);
  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  form.addEventListener('submit', event => {
    event.preventDefault();
    change(next => {
      next.trips.find(item => item.id === trip.id).expenses.push({
        id: uid(), description: requiredText(description.value, 'Expense description'),
        cents: parseAmount(amount.value), paidBy: payer.value,
        participantIds: [...form.querySelectorAll('input[name="participant"]:checked')].map(input => input.value),
      });
    }, 'Expense saved. Everyone’s balance is up to date.');
  });
  updatePreview();
  panel.append(form);
  return panel;
}

function balancePanel(trip) {
  const section = node('section', 'balance-section');
  section.append(node('div', 'eyebrow', 'THE BIG PICTURE'), node('h2', '', 'Everyone’s balance'), node('p', 'section-description', 'What each person paid, minus their share. Open a name to follow the math.'));
  if (!trip.people.length) section.append(node('div', 'empty-state', 'Your crew’s balances will appear here.'));
  const list = node('div', 'balances');
  for (const balance of calculateBalances(trip)) {
    const card = node('details', 'balance-card');
    card.dataset.personName = balance.name;
    const summary = node('summary');
    const person = node('div', 'balance-person');
    person.append(node('strong', '', balance.name), node('span', 'muted small', `Paid ${money(balance.paid, trip.currency)} · Share ${money(balance.share, trip.currency)}`));
    const result = node('div', `balance-result ${balance.net > 0 ? 'positive' : balance.net < 0 ? 'negative' : ''}`);
    result.append(node('strong', 'net-amount', money(Math.abs(balance.net), trip.currency)), node('span', 'small', balance.net > 0 ? 'gets back' : balance.net < 0 ? 'owes' : 'all square'));
    summary.append(person, result, node('span', 'disclosure', '+'));
    const explanation = node('div', 'balance-explanation');
    for (const item of balance.items) {
      const row = node('div', 'ledger-item');
      row.append(node('strong', '', item.description), node('span', '', `Paid ${money(item.paid, trip.currency)} − share ${money(item.share, trip.currency)}`), node('span', 'ledger-net', `= ${item.net > 0 ? '+' : item.net < 0 ? '−' : ''}${money(Math.abs(item.net), trip.currency)}`));
      explanation.append(row);
    }
    if (!balance.items.length) explanation.append(node('p', 'muted', 'No expenses for this person yet.'));
    explanation.append(node('p', 'ledger-total', `${money(balance.paid, trip.currency)} paid − ${money(balance.share, trip.currency)} share = ${balance.net < 0 ? '−' : ''}${money(Math.abs(balance.net), trip.currency)} net`));
    card.append(summary, explanation);
    list.append(card);
  }
  section.append(list, node('p', 'hint', 'Positive net: gets back. Negative net: owes. All net balances add up to zero.'));
  return section;
}

function historyPanel(trip) {
  const section = node('section', 'history-section');
  const heading = node('div', 'section-heading');
  heading.append(node('h2', '', 'The expense trail'), node('span', 'count-pill', String(trip.expenses.length)));
  section.append(heading);
  if (!trip.expenses.length) {
    const empty = node('div', 'empty-state');
    empty.append(node('strong', '', 'A clean slate for a good trip.'), node('p', '', 'Your first expense starts the trail.'));
    section.append(empty);
  }
  for (const expense of [...trip.expenses].reverse()) {
    const card = node('article', 'expense-card');
    const top = node('div', 'expense-top');
    top.append(node('h3', '', expense.description), node('strong', '', money(expense.cents, trip.currency)));
    const payer = trip.people.find(person => person.id === expense.paidBy);
    card.append(top, node('p', 'muted small', `Paid by ${payer.name} · Shared by ${expense.participantIds.length}`));
    const shares = node('div', 'share-chips');
    for (const share of expenseShares(trip, expense)) {
      shares.append(node('span', '', `${trip.people.find(person => person.id === share.personId).name} ${money(share.cents, trip.currency)}`));
    }
    card.append(shares);
    section.append(card);
  }
  return section;
}

$('#new-trip').addEventListener('click', () => {
  if (change(next => { next.currentTripId = null; })) $('#trip-name').focus();
});

$('#create-trip-form').addEventListener('submit', event => {
  event.preventDefault();
  if (change(next => {
    const currency = $('#trip-currency').value;
    if (!CURRENCIES.includes(currency)) throw new Error('Choose a supported currency.');
    const trip = { id: uid(), name: requiredText($('#trip-name').value, 'Trip name'), currency, people: [], expenses: [] };
    next.trips.push(trip);
    next.currentTripId = trip.id;
  }, 'Trip created. Let’s add your people.')) {
    event.target.reset();
    $('#person-name').focus();
  }
});

$('#load-demo').addEventListener('click', () => change(next => {
  const people = ['Alex', 'Blair', 'Casey', 'Drew'].map(name => ({ id: uid(), name }));
  const trip = {
    id: uid(), name: 'Pine Valley weekend', currency: 'EUR', people,
    expenses: [
      { id: uid(), description: 'Lodging', cents: 24000, paidBy: people[0].id, participantIds: people.map(person => person.id) },
      { id: uid(), description: 'Taxi', cents: 3000, paidBy: people[1].id, participantIds: [people[1].id, people[2].id] },
    ],
  };
  next.trips.push(trip);
  next.currentTripId = trip.id;
}, 'Fictional sample created. It is saved only in this browser.'));

try { state = loadState(localStorage); }
catch {
  storageAvailable = false;
  announce('Saved data is unreadable or browser storage is unavailable. Changes are disabled to protect existing data. Check browser storage settings and reload; existing saved data has not been overwritten.', true);
}
render();

async function prepareOffline() {
  const status = $('#offline-status');
  if (!('serviceWorker' in navigator)) {
    status.textContent = 'Local server available offline';
    return;
  }
  try {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    status.textContent = 'Ready for offline use';
  } catch {
    status.textContent = 'Offline cache unavailable; keep the local server running';
  }
}
prepareOffline();
