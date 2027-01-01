// Run with: node --test      All orders here are made up.
const test = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib'), fs = require('node:fs'), path = require('node:path');
const E = require('../engine.js');
const buf = (s) => { const b = Buffer.from(s); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const H = 'Order #,Billing Name,CPO,Order Date,Status,Phone,Type,Cust #,Event,Order Flag';
const csv = (...rows) => buf([H, ...rows].join('\n'));
const D = E.day, one = (o) => ({ n: Math.random().toString(36), d: D('2026-03-03'), c: 10000, x: 0, t: 'REG', e: '', f: '', u: 'a', ...o });

function xlsx(files) { // a tiny zip writer, squeezed like Excel's
  const body = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), z = zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    body.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(dir.length / 2, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  const all = Buffer.concat([...body, d, e]); return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

test('Vector years start on the right Tuesday', () => {
  const want = { 2021: ['2020-12-29', '2021-12-27', 52], 2022: ['2021-12-28', '2022-12-26', 52], 2023: ['2022-12-27', '2023-12-25', 52], 2024: ['2023-12-26', '2024-12-23', 52], 2025: ['2024-12-24', '2025-12-29', 53], 2026: ['2025-12-30', '2026-12-28', 52], 2027: ['2026-12-29', '2027-12-27', 52] };
  for (const [y, w] of Object.entries(want)) assert.deepStrictEqual([E.iso(E.yearStart(+y)), E.iso(E.yearEnd(+y)), E.weekCount(+y)], w);
  assert.deepStrictEqual(['2025-12-29', '2025-12-30', '2026-12-28', '2026-12-29', '2020-12-28', '2020-12-29', '2020-01-01', '2019-12-31'].map((d) => E.yearOf(D(d))), [2025, 2026, 2026, 2027, 2020, 2021, 2020, 2019]);
});
test('reads an Excel file, finds columns by name, and keeps no names or phones', async () => {
  const x = xlsx({ 'xl/sharedStrings.xml': '<sst><si><t>Phone</t></si><si><t>Order Date</t></si><si><t>CPO</t></si><si><r><t>Ord</t></r><r><t>er #</t></r></si><si><t>Pretend &amp; Co</t></si><si><t>Billing Name</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>5</v></c><c r="B1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="E1" t="s"><v>2</v></c><c r="F1" t="s"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2" t="inlineStr"><is><t>555-0100</t></is></c><c r="C2"><v>46084</v></c><c r="D2"/><c r="E2"><v>1439.25</v></c><c r="F2" t="inlineStr"><is><t>77001</t></is></c></row></sheetData></worksheet>' });
  const r = await E.readFile('my_orders.xlsx', x);
  assert.deepStrictEqual([r.orders.length, r.orders[0].c, E.iso(r.orders[0].d), r.bad], [1, 143925, '2026-03-03', 0]);
  assert.deepStrictEqual(r.missing, ['Status', 'Type', 'Event', 'Order Flag', 'Cust #']);
  assert.ok(!/Pretend|555|77001/.test(JSON.stringify(r)));
});
test('wrong files get a plain message', async () => {
  const bad = async (n, b, re) => assert.rejects(E.readFile(n, b), (e) => e instanceof E.FileProblem && re.test(e.message));
  await bad('a.xlsx', buf(''), /empty/); await bad('a.pdf', buf('%PDF-1.7'), /PDF/); await bad('a.csv', buf('x,y\n1,2'), /different list/);
  await bad('a.csv', csv(), /no orders/); await bad('a.csv', csv('1,A,abc,2026-01-02,,,,,,'), /could not read/); await bad('a.png', buf('zzzz'), /not an order list/);
});
test('unreadable rows are counted, never guessed', async () => {
  const r = await E.readFile('a.csv', csv('1,A,"$1,250.50",2026-03-04,Shipped,,REG,9,,', '2,B,oops,2026-03-04,,,,,,', '3,C,50,2026-02-31,,,,,,', '4,D,($20.00),3/4/2026,,,,,,'));
  assert.deepStrictEqual([r.orders.map((o) => o.c), r.bad], [[125050, -2000], 2]);
});
test('the same order in two files counts once, and the newer copy wins', async () => {
  const a = (await E.readFile('a.csv', csv('1,A,100,2026-03-04,Shipped,,REG,9,,', '2,B,200,2026-03-05,Shipped,,REG,8,,'))).orders;
  const b = (await E.readFile('b.csv', csv('2,B,200,2026-03-05,Cancelled,,REG,8,,', '3,C,300,2026-03-06,Shipped,,REG,7,,'))).orders;
  const m = E.merge(a, b); assert.deepStrictEqual([m.orders.length, m.same, m.changed, m.fresh], [3, 1, 1, 1]);
  const R = E.review(m.orders, 2026, D('2027-02-01')); assert.deepStrictEqual([R.now.sold, R.now.dead.sold, R.now.top.length], [40000, 20000, 2]);
});
test('cancelled and voided orders count nowhere', async () => {
  const live = '1,A,100,2026-03-04,Shipped,,REG,9,,', dead = ['Cancelled', 'Cancelled before order receipt', 'Voided'].map((s, i) => `${i + 2},B,900,2026-03-0${i + 5},${s},00012 - Pretend Home Show,BIZ,${i + 20},,Booth Sale/New Customer`);
  const get = async (...r) => E.review((await E.readFile('a.csv', csv(...r))).orders, 2026, D('2027-02-01')).now;
  const a = await get(live, ...dead), b = await get(live), skip = ({ dead: x, last, ...v }) => v;
  assert.deepStrictEqual([a.dead.n, a.dead.sold], [3, 270000]); assert.deepStrictEqual(skip(a), skip(b));
});
test('twin orders with no order number both count, but not again from a second drop', async () => {
  const f = () => E.readFile('a.csv', csv(',A,99,2026-03-09,,,REG,9,,', ',A,99,2026-03-09,,,REG,9,,'));
  const a = (await f()).orders; assert.strictEqual(E.merge(a, (await f()).orders).orders.length, 2); assert.notStrictEqual(a[0].n, a[1].n);
});
test('every order lands in exactly one source', () => {
  const s = (o) => E.source(one(o));
  assert.strictEqual(s({ e: '00012 - Pretend Home Show', t: 'BIZ' }), 'show'); assert.strictEqual(s({ e: '00012 - Pretend Service & Sales Event' }), 'event');
  for (const m of ['Pretend Mall', 'Mall At Sampleville Dec 24\'', 'Sample Fashion Center', 'Example Towne Center', 'Pretend Premium Outlets', 'Sample Galleria']) assert.strictEqual(s({ e: '00012 - ' + m }), 'mall', m);
  for (const m of ['Sample Market Place Swapmeet', 'Big Shopping Festival', 'Art Festival at Town Center', 'Small Town Fair', 'Pretend Fashion Show']) assert.strictEqual(s({ e: '00012 - ' + m }), 'show', m);
  assert.strictEqual(s({ f: 'Service Call', t: 'BIZ' }), 'call'); assert.strictEqual(s({ f: 'Re-order', t: 'BIZ' }), 'gift'); assert.strictEqual(s({ f: 'Other', t: 'RLT' }), 'realtor');
  assert.strictEqual(s({ f: 'Re-order' }), 'reorder'); assert.strictEqual(s({ f: 'Booth Sale/New Customer' }), 'show'); assert.strictEqual(s({}), 'other');
  assert.strictEqual(s({ f: 'New' }), 'fresh'); assert.strictEqual(s({ f: 'Other' }), 'other'); assert.strictEqual(s({ f: 'New', t: 'BIZ' }), 'gift'); assert.strictEqual(s({ f: 'New', e: '00012 - Pretend Home Show' }), 'show');
  const L = [one({ e: '1 - X' }), one({ f: 'Service Call' }), one({ c: 0 }), one({ f: 'Re-order', x: 1 })], v = E.year(L, 2026, D('2027-02-01'));
  assert.strictEqual(Object.values(v.by).reduce((a, t) => a + t.sold, 0), v.sold); assert.strictEqual(v.weeks.reduce((a, b) => a + b, 0), v.sold); assert.strictEqual(v.months.reduce((a, b) => a + b, 0), v.sold); assert.strictEqual(v.n, 2); // the cancelled one is out
});
test('a show is matched across years by name, and unnamed ones are flagged', () => {
  const L = [one({ e: '100 - Pretend Fair 2026' }), one({ e: '101 - Pretend Fair 10/26' }), one({ e: '99999 - UNKNOWN EVENT NUMBER' }), one({ e: '55 - Pretend Fair', d: D('2025-03-03') })];
  const R = E.review(L, 2026, D('2027-02-01')); assert.deepStrictEqual([R.now.events.length, R.now.events[0].times, R.now.noEvent, R.prev.events[0].key === R.now.events[0].key], [1, 2, 1, true]);
});
test('a year that is not over is compared with the same dates last year', () => {
  const L = [one({ d: D('2026-02-03') }), one({ d: D('2026-03-10') }), one({ d: D('2025-02-03') }), one({ d: D('2025-11-03'), c: 990000 })];
  const R = E.review(L, 2026, D('2026-03-12')); assert.deepStrictEqual([R.sofar, R.prev.sold], [true, 10000]);
  assert.strictEqual(E.review(L, 2026, D('2027-03-12')).prev.sold, 1000000); assert.strictEqual(E.review(L, 2026, D('2027-03-12')).now.short, true);
});
test('a few January orders do not hide last year', () => {
  const L = [one({ d: D('2026-02-03') }), one({ d: D('2026-12-20') }), one({ d: D('2027-01-06') })]; assert.strictEqual(E.review(L, undefined, D('2027-01-10')).now.y, 2026);
});
test('customers who came back are found across years', () => {
  const L = [one({ u: 'a', d: D('2025-03-03') }), one({ u: 'b', d: D('2025-03-03') }), one({ u: 'a' }), one({ u: 'a' }), one({ u: 'c' })], R = E.review(L, 2026, D('2027-02-01'));
  assert.deepStrictEqual([R.now.custN, R.now.twice, R.back, R.away], [2, 1, 1, 1]);
});
test('the page can reach nothing outside but its fonts', () => {
  const h = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'); assert.match(h, /default-src 'none'/); assert.match(h, /connect-src 'none'/); assert.match(h, /form-action 'none'/); assert.match(h, /script-src 'self';/);
  for (const f of ['app.js', 'engine.js', 'example.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
});
test('the sign-up box is sealed off from the orders', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), box = /<iframe[^>]*sandbox="([^"]*)"/.exec(read('index.html'));
  assert.ok(box && !/allow-same-origin/.test(box[1])); assert.match(read('join.html'), /connect-src https:\/\/usdnuxnlcugwbgudffye\.supabase\.co;/);
  assert.doesNotMatch(read('join.html') + read('join.js'), /localStorage|engine\.js|app\.js/);
});
test('the page only shows numbers: no advice, and no list of the smallest events', () => {
  const src = ['app.js', 'engine.js', 'index.html'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join(' ');
  assert.doesNotMatch(src, /to work on|sold the least|workOn/i);
});
test('sales split by campaign and by where they came from, and every piece adds back up', () => {
  const show = { e: '00012345 - Pretend Home Show', f: 'Booth Sale/New Customer' }, call = { f: 'Service Call' };
  const O = [one({ d: D('2025-12-30'), c: 100, ...show }), one({ d: D('2026-04-27'), c: 200, ...show }), one({ d: D('2026-04-28'), c: 400, ...show }), one({ d: D('2026-08-31'), c: 800, ...call }), one({ d: D('2026-09-01'), c: 1600, ...show }), one({ d: D('2026-12-28'), c: 3200, ...call })];
  const v = E.review(O, undefined, D('2026-12-30')).now, C = v.campaigns;
  assert.deepEqual(C.map((c) => c.sold), [300, 1200, 4800]); assert.deepEqual(C.map((c) => c.by.show.sold), [300, 400, 1600]);
  assert.equal(v.begun, 3); assert.equal(C.reduce((a, c) => a + c.sold, 0), v.sold);
  for (const [k] of E.SOURCES) assert.equal(C.reduce((a, c) => a + c.by[k].sold, 0), v.by[k].sold);
  const at = (t) => E.review(O.filter((o) => o.d < D(t)), undefined, D(t)).now.begun; assert.equal(at('2026-04-27'), 1); assert.equal(at('2026-04-28'), 2);
});
test('campaign start dates match Vector\'s Close Out Dates for 2026 and 2027', () => {
  const s = (y) => [0, 1, 2].map((i) => E.iso(E.campaignStart(y, i)));
  assert.deepEqual(s(2026), ['2025-12-30', '2026-04-28', '2026-09-01']); assert.deepEqual(s(2027), ['2026-12-29', '2027-04-27', '2027-08-31']);
});
test('2025 had 53 weeks, and Campaign 1 took the extra one', () => {
  assert.equal(E.weekCount(2025), 53); assert.deepEqual([0, 1, 2].map((i) => E.iso(E.campaignStart(2025, i))), ['2024-12-24', '2025-04-29', '2025-09-02']);
  const O = [['2024-12-24', 1], ['2025-04-28', 2], ['2025-04-29', 4], ['2025-09-01', 8], ['2025-09-02', 16], ['2025-12-29', 32]].map(([d, c]) => one({ d: D(d), c: c * 100 }));
  const v = E.review(O, undefined, D('2026-12-30')).now; assert.deepEqual(v.campaigns.map((c) => c.sold), [300, 1200, 4800]); assert.equal(v.sold, 6300);
  assert.equal(E.iso(E.campaignStart(2019, 1)), '2019-04-30'); // before 2021 Vector's dates aren't known, so there is no extra week to place
});
test('the front page says it is only as accurate as the tags, with the real label names', () => {
  const box = /<div id="tags"[\s\S]*?<\/div>/.exec(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'))[0];
  assert.match(box, /only as accurate as your tags/); for (const k of ['fresh', 'reorder', 'other']) assert.ok(box.includes(`<b>${E.NAME[k]}</b>`), k);
});
test('a show splits into booth, free look, service call and not marked, and the pieces add back up', () => {
  const e = '10 - Pretend Home Show', L = [['Booth Sale/New Customer', 50000], ['Booth Sale/Customer Reorder', 20000], ['Event Free Look Lead/New Customer', 7000], ['Event Service Call Lead/Customer Reorder', 9000], ['New', 1000]].map(([f, c]) => one({ e, f, c }));
  const [s] = E.review([...L, one({ e, f: 'Event Service Call Lead/New Customer', c: 99900, x: 1 }), one({ f: 'Service Call', c: 40000 })], 2026, D('2026-12-31')).now.events;
  assert.deepStrictEqual(Object.fromEntries(Object.entries(s.at).map(([k, t]) => [k, [t.n, t.sold]])), { booth: [2, 70000], look: [1, 7000], call: [1, 9000], none: [1, 1000] });
  assert.strictEqual(Object.values(s.at).reduce((a, t) => a + t.sold, 0), s.sold);
  assert.match(fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8'), /Outside the booth only counts orders tagged to the show\./);
});
