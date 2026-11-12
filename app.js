const meals = [
  { id: 'burger', name: 'Chicken Burger', price: 600 },
  { id: 'shawarma', name: 'Shawarma', price: 500 },
  { id: 'falafel', name: 'Falafel', price: 500 }
];
const samples = [
  { id: 1, name: 'Maya T.', meal: 'burger', payment: 'unpaid', collected: false },
  { id: 2, name: 'Ren S.', meal: 'shawarma', payment: 'paid', collected: true },
  { id: 3, name: 'Alex K.', meal: 'falafel', payment: 'later', collected: true }
];
const paymentLabels = { unpaid: 'Cash due', paid: 'Cash received', later: 'Pay later' };
const storageKey = 'canteenos-lunch-notepad-v1';
const $ = id => document.getElementById(id);
const money = price => '¥' + price.toLocaleString('en-JP');
const mealFor = id => meals.find(meal => meal.id === id);
let orders = structuredClone(samples);
let selected = null;
let lastOrder = null;

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved) && saved.length && saved.every(order =>
    order && Number.isSafeInteger(order.id) && typeof order.name === 'string' &&
    mealFor(order.meal) && Object.hasOwn(paymentLabels, order.payment) &&
    typeof order.collected === 'boolean'
  )) orders = saved;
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
  const label = document.createElement('label');
  label.className = 'meal';
  label.innerHTML = '<input type="radio" name="meal" required value="' + meal.id + '"><strong>' +
    meal.name + '</strong><span class="money">' + money(meal.price) + '</span>';
  $('menu').append(label);
}

function updateSelection() {
  const input = $('order-form').querySelector('input[name=meal]:checked');
  const meal = mealFor(input?.value);
  $('selection').firstElementChild.textContent = meal?.name ?? 'Choose a meal';
  $('selection').lastElementChild.textContent = meal ? money(meal.price) : '—';
}

function updateReceipt() {
  const order = orders.find(entry => entry.id === lastOrder);
  if (!order) return;
  const meal = mealFor(order.meal);
  $('receipt-name').textContent = order.name + ' · ' + meal.name;
  $('receipt-price').textContent = money(meal.price);
  $('receipt-payment').textContent = order.payment === 'unpaid'
    ? 'Staff will call your name. Pay ' + money(meal.price) + ' in cash when you get your meal.'
    : paymentLabels[order.payment] + (order.collected ? ' · Meal collected.' : ' · Waiting for pickup.');
}

function resetForm() {
  lastOrder = null;
  $('order-form').reset();
  $("student-name").setCustomValidity("");

  $('order-form').hidden = false;
  $('receipt').hidden = true;
  updateSelection();
}

$('menu').addEventListener('change', updateSelection);
$('student-name').addEventListener('input', event => event.target.setCustomValidity(''));
$('order-form').addEventListener('submit', event => {
  event.preventDefault();
  const field = $('student-name');
  const name = field.value.trim();
  if (!name) {
    field.setCustomValidity('Enter the name staff should call.');
    field.reportValidity();
    return;
  }
  const meal = mealFor(new FormData(event.currentTarget).get('meal'));
  if (!meal || lastOrder !== null) return;
  lastOrder = Math.max(...orders.map(order => order.id)) + 1;
  selected = lastOrder;
  orders.unshift({ id: lastOrder, name, meal: meal.id, payment: 'unpaid', collected: false });
  save();
  updateReceipt();
  $('order-form').hidden = true;
  $('receipt').hidden = false;
  $('receipt-title').focus();
});

function status(order) {
  return '<span class="status ' + order.payment + '">' + paymentLabels[order.payment] + '</span>';
}

function renderStaff() {
  const query = $('search').value.trim().toLowerCase();
  const visible = orders.filter(order => order.name.toLowerCase().includes(query));
  if (!visible.some(order => order.id === selected)) selected = null;
  $('orders').replaceChildren();
  if (!visible.length) $('orders').innerHTML = '<p class="empty">No matching names.</p>';
  for (const order of visible) {
    const meal = mealFor(order.meal);
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'order-row';
    row.dataset.order = order.id;
    row.setAttribute('aria-pressed', String(order.id === selected));
    row.innerHTML = '<span><b></b><small>' + meal.name + ' · ' + money(meal.price) +
      '</small></span><span class="row-state">' + status(order) +
      '<small>' + (order.collected ? 'Collected' : 'Waiting for pickup') + '</small></span>';
    row.querySelector('b').textContent = order.name;
    $('orders').append(row);
  }
  const order = visible.find(entry => entry.id === selected);
  const detail = $('detail');
  if (!order) {
    detail.innerHTML = '<p>Choose a name from the notepad to check payment and pickup.</p>';
    return;
  }
  const meal = mealFor(order.meal);
  const paymentAction = order.payment === 'paid'
    ? '<button class="quiet" data-action="unpay">Undo cash tick</button>'
    : '<button class="primary" data-action="pay">Tick cash received · ' + money(meal.price) + '</button>';
  const exception = order.payment === 'unpaid' && !order.collected
    ? '<details><summary>Forgot their money?</summary><p>If the coordinator approves, keep this order on the list as pay later.</p><button class="outline" data-action="later">Record approved pay later</button></details>'
    : '';
  const collect = !order.collected && order.payment !== 'unpaid'
    ? '<button class="outline" data-action="collect">Mark meal collected</button>'
    : '';
  detail.innerHTML = '<h3></h3><div class="line"><span>' + meal.name + '</span><strong>' + money(meal.price) +
    '</strong></div>' + status(order) + '<p>' + (order.collected ? 'Meal collected.' : 'Waiting for pickup.') +
    '</p><div class="actions">' + paymentAction + collect + exception + '</div>';
  detail.querySelector('h3').textContent = order.name;
}

$('search').addEventListener('input', renderStaff);
$('new-order').addEventListener('click', () => {
  resetForm();
  $('menu').querySelector('input').focus();
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.view) {
    if (button === $('receipt').querySelector('[data-view]')) {
      $('search').value = '';
      selected = lastOrder;
    }
    show(button.dataset.view);
  } else if (button.dataset.order) {
    selected = Number(button.dataset.order);
    renderStaff();
    $('detail-title').focus();
  } else if (button.dataset.action) {
    const order = orders.find(entry => entry.id === selected);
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
    $('detail-title').focus();
    announce(order.name + ' · ' + paymentLabels[order.payment] + (order.collected ? ' · Meal collected.' : ''));
  } else if (button.id === 'reset') {
    orders = structuredClone(samples);
    selected = null;
    $('search').value = '';
    resetForm();
    save();
    show('student');
    announce('Demo reset.');
  }
});

const demoIngredients = [
  { name: 'Burger buns', meals: 'Chicken Burger', unit: 'buns', onHand: 8, target: 20 },
  { name: 'Chicken patties', meals: 'Chicken Burger', unit: 'patties', onHand: 12, target: 20 },
  { name: 'Flatbreads', meals: 'Shawarma', unit: 'flatbreads', onHand: 6, target: 15 },
  { name: 'Chickpeas', meals: 'Falafel', unit: 'cans', onHand: 10, target: 10 }
];

const stockForm = $('stock-form');
const stockRows = demoIngredients.map((ingredient, index) => {
  const row = document.createElement('div');
  row.className = 'stock-row';
  row.innerHTML = '<div><strong>' + ingredient.name + '</strong><small>' + ingredient.meals +
    '</small><small>Target ' + ingredient.target + ' ' + ingredient.unit + '</small></div>' +
    '<label class="stock-count" for="stock-' + index + '">On hand<input id="stock-' + index +
    '" aria-label="' + ingredient.name + ' on hand (' + ingredient.unit + ')" type="number" required min="0" max="9999" step="1" value="' +
    ingredient.onHand + '"></label><output for="stock-' + index + '"></output>';
  $('stock-list').append(row);
  return { ingredient, input: row.querySelector('input'), output: row.querySelector('output') };
});

function shortage({ ingredient, input }) {
  return input.validity.valid ? Math.max(0, ingredient.target - input.valueAsNumber) : null;
}

function updateStock() {
  for (const row of stockRows) {
    const needed = shortage(row);
    row.output.textContent = needed === null ? 'Check count' : needed ? needed + ' needed' : 'Enough';
    row.output.className = 'status ' + (needed === 0 ? 'paid' : 'unpaid');
  }
  $('request').hidden = true;
  $('stock-feedback').textContent = '';
  $('copy-feedback').textContent = '';
}

stockForm.addEventListener('input', updateStock);
stockForm.addEventListener('submit', event => {
  event.preventDefault();
  const lines = stockRows.flatMap(row => {
    const needed = shortage(row);
    return needed ? ['- ' + row.ingredient.name + ': ' + needed + ' ' + row.ingredient.unit] : [];
  });
  if (!lines.length) {
    $('stock-feedback').textContent = 'All ingredients meet their targets. No restock needed.';
    return;
  }
  $('request-text').value = ['Canteen restock request (demo)', 'Please order the following:', ...lines].join('\n');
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
