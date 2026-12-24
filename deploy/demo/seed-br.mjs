// Fills an EMPTY database with a Brazilian sample restaurant for the public demo
// (deploy/demo-reset.sh runs it after wiping the database). Only uses the app's
// own HTTP API, so it needs nothing but Node 22 inside the backend container:
//   docker exec -i <backend> node --input-type=module - < deploy/demo/seed-br.mjs
// Needs in the backend environment: DEMO_MODE=true, DEMO_USER_EMAIL and SETUP_TOKEN.
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const BASE = `http://localhost:${process.env.PORT || 4000}/api/v1`;
const EMAIL = process.env.DEMO_USER_EMAIL;
const SETUP_TOKEN = process.env.SETUP_TOKEN;
if (process.env.DEMO_MODE !== 'true' || !EMAIL) throw new Error('DEMO_MODE=true e DEMO_USER_EMAIL são obrigatórios');
if (!SETUP_TOKEN) throw new Error('SETUP_TOKEN ausente: a conta inicial não pode ser criada');

const log = (m) => console.log('  ' + m);
let cookie = '';
let branchId = '';
async function api(method, path, body) {
  const url = BASE + path + (branchId && !path.includes('branchId=') ? `${path.includes('?') ? '&' : '?'}branchId=${branchId}` : '');
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${typeof json === 'string' ? json : JSON.stringify(json.message ?? json)}`);
  const set = r.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return json;
}

// 1. The restaurant and its owner. The owner is the demo visitor
//    (DEMO_USER_EMAIL); the password is random and never stored anywhere.
await api('POST', '/auth/register', {
  restaurantName: 'Bistrô Largestone (Demo)',
  branchName: 'Centro',
  ownerName: 'Visitante da demonstração',
  email: EMAIL,
  password: randomBytes(24).toString('hex'),
  setupToken: SETUP_TOKEN,
  regionalSettings: { country: 'BR', currency: 'BRL', timezone: 'America/Sao_Paulo', taxRegime: 'BRAZIL' },
});
const branches = await api('GET', '/branches');
branchId = (Array.isArray(branches) ? branches : branches.items)[0].id;
log('restaurante criado');

// 2. Brazilian settings: 10% service, CNPJ, Pix. The Pix key is a random
//    "chave aleatória" that belongs to nobody: a bank app reading the QR code
//    finds no such key, so no visitor can send real money anywhere.
await api('PATCH', '/settings/restaurant', {
  legalName: 'Bistrô Largestone Ltda. (demonstração)',
  pixKey: randomUUID(),
  pixMerchantName: 'BISTRO LARGESTONE',
  pixMerchantCity: 'SAO PAULO',
});
await api('PATCH', '/settings/branch', {
  address: 'Av. Paulista, 1000 - Bela Vista, São Paulo - SP, 01310-100',
  phone: '(11) 3000-0000',
  taxId: '11222333000181',
  taxMode: 'INCLUSIVE',
  serviceChargePercent: 10,
});
log('configurações BR (10%, CNPJ, Pix)');

// 3. Kitchen stations and menu.
const cozinha = await api('POST', '/menu/stations', { name: 'Cozinha' });
const bar = await api('POST', '/menu/stations', { name: 'Bar' });
const menu = [
  ['Entradas', cozinha, [
    ['Pão de queijo (6 un.)', 'Assado na hora, com queijo canastra.', 18, { prep: 10 }],
    ['Coxinha de frango (4 un.)', 'Massa de batata e recheio de frango com catupiry.', 26, { veg: false, prep: 12 }],
    ['Bolinho de bacalhau (6 un.)', 'Com limão e pimenta biquinho.', 38, { veg: false, prep: 12 }],
    ['Mandioca frita', 'Porção com maionese da casa.', 24, { prep: 15 }],
  ]],
  ['Pratos principais', cozinha, [
    ['Feijoada completa', 'Arroz, couve, farofa, torresmo e laranja. Serve 1.', 64, { veg: false, prep: 20, sides: true }],
    ['Moqueca de peixe', 'Peixe branco no leite de coco e dendê, com arroz e pirão.', 78, { veg: false, prep: 30 }],
    ['Picanha na chapa', 'Com arroz, feijão-tropeiro e vinagrete.', 89, { veg: false, prep: 25, point: true }],
    ['Strogonoff de frango', 'Com arroz e batata palha.', 52, { veg: false, prep: 20 }],
    ['Risoto de cogumelos', 'Arroz arbóreo, shiitake e parmesão.', 58, { prep: 25 }],
  ]],
  ['Bebidas', bar, [
    ['Caipirinha de limão', 'Cachaça artesanal, limão e açúcar.', 28, { prep: 5 }],
    ['Suco de laranja (500 ml)', 'Natural, sem açúcar.', 14, { prep: 5 }],
    ['Guaraná (lata)', '', 8, { prep: 1 }],
    ['Água mineral (500 ml)', 'Com ou sem gás.', 6, { prep: 1 }],
    ['Chope (300 ml)', '', 14, { prep: 2 }],
  ]],
  ['Sobremesas', cozinha, [
    ['Pudim de leite', 'Receita da casa.', 18, { prep: 5 }],
    ['Brigadeiro de colher', 'Com granulado belga.', 16, { prep: 5 }],
    ['Petit gâteau', 'Com sorvete de creme.', 29, { prep: 12 }],
  ]],
];
const point = await api('POST', '/menu/modifier-groups', {
  name: 'Ponto da carne', minSelect: 1, maxSelect: 1, isRequired: true,
  modifiers: [
    { name: 'Mal passada', sortOrder: 0 },
    { name: 'Ao ponto', isDefault: true, sortOrder: 1 },
    { name: 'Bem passada', sortOrder: 2 },
  ],
});
const sides = await api('POST', '/menu/modifier-groups', {
  name: 'Adicionais', minSelect: 0, maxSelect: 3,
  modifiers: [
    { name: 'Porção extra de farofa', priceAdjustment: 6, sortOrder: 0 },
    { name: 'Torresmo extra', priceAdjustment: 12, sortOrder: 1 },
    { name: 'Couve extra', priceAdjustment: 6, sortOrder: 2 },
  ],
});
// Photos (deploy/demo/fotos, credits in CREDITOS.md): demo-reset.sh copies them
// into the container. Without the folder the menu simply has no pictures.
const PHOTO_DIR = process.env.PHOTO_DIR || '/tmp/fotos';
const photos = {
  'Pão de queijo (6 un.)': 'pao-de-queijo', 'Coxinha de frango (4 un.)': 'coxinha', 'Bolinho de bacalhau (6 un.)': 'bolinho-bacalhau',
  'Mandioca frita': 'mandioca-frita', 'Feijoada completa': 'feijoada', 'Moqueca de peixe': 'moqueca', 'Picanha na chapa': 'picanha',
  'Strogonoff de frango': 'strogonoff', 'Risoto de cogumelos': 'risoto-cogumelos', 'Caipirinha de limão': 'caipirinha',
  'Suco de laranja (500 ml)': 'suco-laranja', 'Guaraná (lata)': 'guarana', 'Água mineral (500 ml)': 'agua', 'Chope (300 ml)': 'chope',
  'Pudim de leite': 'pudim', 'Brigadeiro de colher': 'brigadeiro', 'Petit gâteau': 'petit-gateau',
};
async function uploadFile(file, type) {
  if (!existsSync(file)) return undefined;
  const form = new FormData();
  form.append('file', new Blob([readFileSync(file)], { type }), file.split('/').pop());
  const r = await fetch(`${BASE}/menu/items/upload-image?branchId=${branchId}`, { method: 'POST', headers: { cookie }, body: form });
  if (!r.ok) { log(`! envio ${file}: ${r.status}`); return undefined; }
  return (await r.json()).url;
}
const uploadPhoto = (name) => (photos[name] ? uploadFile(`${PHOTO_DIR}/${photos[name]}.jpg`, 'image/jpeg') : undefined);
// Restaurant logo (own artwork, not a third-party photo): shows in the panel and on the table menu.
const logoUrl = await uploadFile(`${PHOTO_DIR}/logo.png`, 'image/png');
if (logoUrl) await api('PATCH', '/settings/restaurant', { logoUrl });
const items = {};
for (const [i, [category, station, list]] of menu.entries()) {
  const cat = await api('POST', '/menu/categories', { name: category, sortOrder: i });
  for (const [name, description, price, o] of list) {
    items[name] = await api('POST', '/menu/items', {
      categoryId: cat.id,
      stationId: station.id,
      name,
      ...(description ? { description } : {}),
      price,
      ...((imageUrl) => (imageUrl ? { imageUrl } : {}))(await uploadPhoto(name)),
      isVeg: o.veg ?? true,
      prepTimeMinutes: o.prep,
      modifierGroupIds: [...(o.point ? [point.id] : []), ...(o.sides ? [sides.id] : [])],
    });
  }
}
log(`cardápio: ${Object.keys(items).length} itens`);

// 4. Dining room with 12 tables, each with its QR code ready to print.
const floor = await api('POST', '/tables/floors', { name: 'Salão' });
await api('POST', '/tables/bulk', {
  floorId: floor.id,
  numbers: Array.from({ length: 12 }, (_, i) => String(i + 1)),
  capacity: 4,
  columns: 4,
});
const floors = await api('GET', '/tables/floors');
const tables = floors.flatMap((f) => f.tables ?? []);
for (const t of tables) await api('POST', `/tables/${t.id}/qr-token`);
log(`${tables.length} mesas com QR`);

// 5. Delivery by CEP range.
await api('POST', '/delivery/zones', { name: 'Centro e Bela Vista', fee: 6.9, minOrderAmount: 30, etaMinutes: 40, pincodes: ['010*', '011*', '013*'] });
await api('POST', '/delivery/zones', { name: 'Zona Sul', fee: 9.9, minOrderAmount: 50, etaMinutes: 60, pincodes: ['04*'] });
log('zonas de entrega por CEP');

// 6. A little movement so the dashboard is not empty: two paid bills, one
//    table still eating and one order waiting in the kitchen.
const byNumber = (n) => tables.find((t) => String(t.number) === String(n));
const order = (tableNo, lines, guestName) => api('POST', '/orders', {
  type: 'DINE_IN',
  tableId: byNumber(tableNo).id,
  ...(guestName ? { guestName } : {}),
  items: lines.map(([name, quantity, modifierIds = []]) => ({ menuItemId: items[name].id, quantity, modifierIds })),
});
// Paid with the 10% service charge, as a waiter would close the bill.
const pay = async (o, method) => {
  const tipAmount = Math.round(Number(o.subtotal) * 10) / 100;
  const bill = await api('POST', `/orders/${o.id}/bill-preview`, { tipAmount });
  await api('POST', `/orders/${o.id}/checkout`, { tipAmount, payments: [{ method, amount: Number(bill.balanceDue) }] });
};
const aoPonto = point.modifiers?.find((m) => m.name === 'Ao ponto')?.id;
const paid1 = await order(1, [['Feijoada completa', 2], ['Caipirinha de limão', 2], ['Pudim de leite', 1]]);
await pay(paid1, 'UPI').catch((e) => log(`! pagamento 1: ${e.message}`));
const paid2 = await order(5, [['Picanha na chapa', 1, aoPonto ? [aoPonto] : []], ['Chope (300 ml)', 2]]);
await pay(paid2, 'CARD').catch((e) => log(`! pagamento 2: ${e.message}`));
await order(3, [['Moqueca de peixe', 1], ['Suco de laranja (500 ml)', 2], ['Pão de queijo (6 un.)', 1]], 'Ana');
await order(7, [['Strogonoff de frango', 2], ['Guaraná (lata)', 2]]);
log('pedidos de exemplo');
console.log('demo pronta');
