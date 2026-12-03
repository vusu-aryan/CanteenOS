const meals = [
  { id: 'burger', name: 'Chicken Burger', price: 500 },
  { id: 'shawarma', name: 'Shawarma', price: 500 },
  { id: 'falafel', name: 'Falafel', price: 500 }
];
const samples = [
  { id: 1, name: 'Maya T.', items: [{ meal: 'burger', quantity: 2 }, { meal: 'falafel', quantity: 1 }], payment: 'unpaid', collected: false },
  { id: 2, name: 'Ren S.', meal: 'shawarma', payment: 'paid', collected: false },
  { id: 3, name: 'Alex K.', meal: 'falafel', payment: 'later', collected: true }
];
const paymentLabels = { unpaid: 'Cash due', paid: 'Cash received', later: 'Pay later' };
const maxPortionsPerMeal = 10;
// Keep older orders readable even if they exceeded today's order limit.
const maxSavedPortionsPerMeal = 99;
const storageKey = 'canteenos-lunch-notepad-v1';
const $ = id => document.getElementById(id);
const money = price => '¥' + price.toLocaleString('en-JP');
const mealFor = id => meals.find(meal => meal.id === id);
function normalizeOrder(order, legacyPrices = false) {
  const items = order.items ?? [{ meal: order.meal, quantity: 1 }];
  return { ...order, items: items.map(item => ({
    ...item,
    unitPrice: item.unitPrice ?? (legacyPrices && item.meal === 'burger' ? 600 : mealFor(item.meal).price)
  })) };
}

const totalFor = order => order.items.reduce((total, item) => total + (item.unitPrice ?? mealFor(item.meal).price) * item.quantity, 0);
const itemsText = order => order.items.map(item => item.quantity + ' × ' + mealFor(item.meal).name).join(', ');
let orders = samples.map(order => normalizeOrder(order));
let lastOrder = null;

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved) && saved.length && saved.every(order =>
    order && Number.isSafeInteger(order.id) && typeof order.name === 'string' &&
    normalizeOrder(order).items.length > 0 &&
    normalizeOrder(order).items.every(item => mealFor(item.meal) && Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= maxSavedPortionsPerMeal) &&
    Object.hasOwn(paymentLabels, order.payment) &&
    typeof order.collected === 'boolean'
  )) orders = saved.map(order => normalizeOrder(order, true));
} catch { /* Storage is optional for the walkthrough. */ }

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(orders)); }
  catch { /* Both views still share the order in this tab. */ }
}

function announce(text) {
  $('announcement').textContent = text;
}

function show(view) {
  for (const name of ['student', 'staff']) $(name).hidden = name !== view;
  for (const button of document.querySelectorAll('nav [data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (view === 'staff') renderStaff();
  else updateReceipt();
  $(view + '-title').focus();
}

for (const meal of meals) {
  const row = document.createElement('li');
  row.className = 'meal-row';
  row.innerHTML = `
    <div class="meal-info"><strong>${meal.name}</strong><span>${money(meal.price)} each</span></div>
    <div class="stepper" role="group" aria-label="${meal.name} portions">
      <button type="button" data-step="-1" aria-label="Remove one ${meal.name}" aria-disabled="true">−</button>
      <input class="qty" aria-label="${meal.name} quantity" type="number" min="0" max="${maxPortionsPerMeal}" value="0" data-meal="${meal.id}" readonly tabindex="-1">
      <button type="button" data-step="1" aria-label="Add one ${meal.name}">+</button>
    </div>`;
  $('menu').append(row);
}

$('menu').addEventListener('click', event => {
  const button = event.target.closest('[data-step]');
  if (!button || button.getAttribute('aria-disabled') === 'true') return;
  const quantity = button.parentElement.querySelector('input');
  quantity.valueAsNumber += Number(button.dataset.step);
  updateSelection();
  announce(mealFor(quantity.dataset.meal).name + ': ' + quantity.value + '. Total ' + $('total').textContent);
});

function cartItems() {
  return Array.from($('menu').querySelectorAll('input')).filter(input => input.valueAsNumber > 0)
    .map(input => ({ meal: input.dataset.meal, quantity: input.valueAsNumber }));
}

function updateSelection() {
  const items = cartItems();
  const total = totalFor({ items });
  $('total').textContent = money(total);
  $('review').disabled = total === 0;
  for (const quantity of $('menu').querySelectorAll('.qty')) {
    const stepper = quantity.parentElement;
    stepper.firstElementChild.setAttribute('aria-disabled', String(quantity.valueAsNumber === 0));
    stepper.lastElementChild.setAttribute('aria-disabled', String(quantity.valueAsNumber === Number(quantity.max)));
  }
  $('selection').firstElementChild.textContent = items.length ? itemsText({ items }) : 'Choose your meals';
  $('selection').lastElementChild.textContent = items.length ? money(totalFor({ items })) : '—';
  $('cart-feedback').textContent = '';
}

function updateReceipt() {
  const order = orders.find(entry => entry.id === lastOrder);
  if (!order) return;
  $('receipt-name').textContent = order.name + ' · ' + itemsText(order);
  $('receipt-price').textContent = money(totalFor(order));
  $('receipt-payment').textContent = order.payment === 'unpaid'
    ? 'Staff will call your name. Pay ' + money(totalFor(order)) + ' in cash when you get your meal.'
    : paymentLabels[order.payment] + (order.collected ? ' · Meal collected.' : ' · Waiting for pickup.');
}

function resetForm() {
  lastOrder = null;
  $('order-form').reset();
  reviewMode(false);
  $("student-name").setCustomValidity("");

  $('order-form').hidden = false;
  $('receipt').hidden = true;
  updateSelection();
}

function reviewMode(active) {
  $('choose').hidden = active;
  $('review-panel').hidden = !active;
  $('student-name').disabled = !active;
}

$('review').onclick = () => {
  reviewMode(true);
  $('student-name').focus();
};
$('edit').onclick = () => {
  reviewMode(false);
  $('menu').querySelector('[data-step="1"]').focus();
};
$('student-name').addEventListener('input', event => event.target.setCustomValidity(''));
$('order-form').addEventListener('submit', event => {
  event.preventDefault();
  if ($('review-panel').hidden) {
    if (!$('review').disabled) $('review').click();
    return;
  }
  const field = $('student-name');
  const name = field.value.trim();
  if (!name) {
    field.setCustomValidity('Enter the name staff should call.');
    field.reportValidity();
    return;
  }
  const items = cartItems();
  if (lastOrder !== null) return;
  if (!items.length) {
    $('cart-feedback').textContent = 'Add at least one meal.';
    $('menu').querySelector('[data-step="1"]').focus();
    return;
  }
  lastOrder = Math.max(...orders.map(order => order.id)) + 1;
  orders.unshift(normalizeOrder({ id: lastOrder, name, items, payment: 'unpaid', collected: false }));
  save();
  updateReceipt();
  $('order-form').hidden = true;
  $('receipt').hidden = false;
  $('receipt-title').focus();
});

function renderStaff() {
  const query = $('search').value.trim().toLowerCase();
  const visible = orders.filter(order => order.name.toLowerCase().includes(query));
  const board = $('orders');
  board.replaceChildren();
  for (const title of ['Check payment', 'Ready for pickup', 'Collected']) {
    const lane = document.createElement('section');
    lane.className = 'lane';
    const heading = document.createElement('h2');
    heading.textContent = title;
    lane.append(heading);
    for (const order of visible) {
      const stage = order.collected ? 'Collected' : order.payment === 'unpaid' ? 'Check payment' : 'Ready for pickup';
      if (stage !== title) continue;
      const card = document.createElement('article');
      card.className = 'ticket';
      card.tabIndex = -1;
      card.id = 'ticket-' + order.id;
      for (const [tag, text] of [['strong', order.name], ['small', itemsText(order)], ['small', money(totalFor(order)) + ' · ' + paymentLabels[order.payment]]]) {
        const line = document.createElement(tag);
        line.textContent = text;
        card.append(line);
      }
      function action(key, label, container) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.action = key;
        button.dataset.ticket = order.id;
        button.textContent = label;
        if (container === card) button.className = 'primary';
        container.append(button);
      }

      const ready = !order.collected && order.payment !== 'unpaid';
      if (ready) action('collect', 'Mark meal collected', card);
      else if (order.payment !== 'paid') action('pay', 'Record cash received', card);

      const options = document.createElement('details');
      options.innerHTML = '<summary>More options</summary>';
      if (order.payment === 'paid') action('unpay', 'Undo cash tick', options);
      if (order.payment === 'unpaid' && !order.collected) action('later', 'Record approved pay later', options);
      if (ready && order.payment === 'later') action('pay', 'Record cash received', options);
      if (options.childElementCount > 1) card.append(options);
      lane.append(card);
    }
    if (lane.childElementCount === 1) {
      const empty = document.createElement('p');
      empty.className = 'note';
      empty.textContent = query ? 'No matching slips.' : 'No slips here.';
      lane.append(empty);
    }
    board.append(lane);
  }
}

$('search').addEventListener('input', renderStaff);
$('new-order').addEventListener('click', () => {
  resetForm();
  $('menu').querySelector('[data-step="1"]').focus();
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.view) {
    if (button === $('receipt').querySelector('[data-view]')) {
      $('search').value = '';
    }
    show(button.dataset.view);
    if (button.closest('#receipt')) $('ticket-' + lastOrder)?.focus();
  } else if (button.dataset.action) {
    const order = orders.find(entry => entry.id === Number(button.dataset.ticket));
    if (!order) return;
    const action = button.dataset.action;
    if (action === 'pay' && order.payment !== 'paid') {
      order.previousPayment = order.payment;
      order.payment = 'paid';
    }
    if (action === 'unpay' && order.payment === 'paid') order.payment = order.previousPayment === 'later' ? 'later' : 'unpaid';
    if (action === 'later' && order.payment === 'unpaid' && !order.collected) order.payment = 'later';
    if (action === 'collect' && order.payment !== 'unpaid') order.collected = true;
    save();
    renderStaff();
    $('ticket-' + order.id).focus();
    announce(order.name + ' · ' + paymentLabels[order.payment] + (order.collected ? ' · Meal collected.' : ''));
  } else if (button.id === 'reset') {
    orders = samples.map(order => normalizeOrder(order));
    $('search').value = '';
    resetForm();
    save();
    show('student');
    announce('Canteen data reset.');
  }
});

const demoIngredients = [
  { name: 'Burger buns', meals: 'Chicken Burger' },
  { name: 'Chicken patties', meals: 'Chicken Burger' },
  { name: 'Flatbreads', meals: 'Shawarma' },
  { name: 'Chickpeas', meals: 'Falafel' }
];

const stockForm = $('stock-form');
const stockRows = demoIngredients.map((ingredient, index) => {
  const row = document.createElement('div');
  row.className = 'stock-row';
  row.innerHTML = '<div><strong>' + ingredient.name + '</strong><small>' + ingredient.meals +
    '</small></div><label class="visually-hidden" for="stock-' + index + '">' + ingredient.name +
    ' availability</label><select id="stock-' + index + '"><option value="in">In stock</option><option value="out">Out of stock</option></select>';
  $('stock-list').append(row);
  return { ingredient, input: row.querySelector('select') };
});

function updateStock() {
  for (const row of stockRows) row.input.className = row.input.value === 'in' ? 'stock-in' : 'stock-out';
  $('request').hidden = true;
  $('stock-feedback').textContent = '';
  $('copy-feedback').textContent = '';
}

stockForm.addEventListener('change', updateStock);
stockForm.addEventListener('submit', event => {
  event.preventDefault();
  const lines = stockRows.filter(row => row.input.value === 'out').map(row => '- ' + row.ingredient.name);
  if (!lines.length) {
    $('stock-feedback').textContent = 'Everything is in stock. No restock needed.';
    return;
  }
  $('request-text').value = ['Canteen restock request', 'We are out of these ingredients. Please arrange a restock:', ...lines].join('\n');
  $('request').hidden = false;
  $('request-text').focus();
});

$('copy-request').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('request-text').value);
    $('copy-feedback').textContent = 'Request copied.';
  } catch {
    $('request-text').focus();
    $('request-text').select();
    $('copy-feedback').textContent = 'Use Cmd+C or Ctrl+C to copy.';
  }
});

$('reset').addEventListener('click', () => {
  stockForm.reset();
  $('ingredients').open = false;
  updateStock();
});

updateStock();
