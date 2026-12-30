// The math behind CUTCO Year Review. No page code in here, so the tests can run it on its own.
// Money is kept in whole cents. Days are whole numbers (days since Jan 1, 1970) so time zones can't move an order.
(function (root) {
'use strict';

// ---------- Vector's calendar ----------
// First day (a Tuesday) of each Vector year. 2021 to 2026 were checked against the tab weeks in real order
// exports. 2026 and 2027 also match Vector's Close Out Dates page.
const STARTS = { 2021: '2020-12-29', 2022: '2021-12-28', 2023: '2022-12-27', 2024: '2023-12-26', 2025: '2024-12-24', 2026: '2025-12-30', 2027: '2026-12-29', 2028: '2027-12-28' };
const FIRST = 2021, LAST = 2028;
const day = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
const wd = (d) => new Date(d * 864e5).getUTCDay();
const memo = {};
// After the known years: a year ends on the last Monday on or before December 29 (true for every year we know).
// Before 2021 we don't know Vector's dates, so a year is January 1 to December 31.
function yearStart(y) {
  if (memo[y] !== undefined) return memo[y];
  let s;
  if (STARTS[y]) s = day(STARTS[y]);
  else if (y > LAST) { let e = day((y - 1) + '-12-29'); while (wd(e) !== 1) e--; s = e + 1; }
  else s = day(y + '-01-01');
  return (memo[y] = s);
}
const yearEnd = (y) => yearStart(y + 1) - 1;
function yearOf(d) { let y = +iso(d).slice(0, 4) + 1; while (yearStart(y) > d) y--; return y; }
const weekOne = (y) => { let s = yearStart(y); while (wd(s) !== 2) s--; return s; };
const weekCount = (y) => Math.floor((yearEnd(y) - weekOne(y)) / 7) + 1;
const datesKnown = (y) => y >= FIRST;

// ---------- Reading files ----------
class FileProblem extends Error {}
const unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, c) => {
  c = c.toLowerCase();
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[c];
  if (named) return named;
  const n = c[1] === 'x' ? parseInt(c.slice(2), 16) : +c.slice(1);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
const MAX = 80e6;

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new FileProblem('This browser is too old to open Excel files. Update it, or use the latest Chrome, Safari or Edge.');
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > MAX) { reader.cancel(); throw new FileProblem('This file is far bigger than an order list should be, so it was not opened.'); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), td = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new FileProblem('This file looks cut off. Export it again and drop in the new copy.');
  const files = {}; let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new FileProblem('This file looks damaged. Export it again and drop in the new copy.');
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    files[td.decode(u.subarray(p + 46, p + 46 + nl))] = { method, size, off };
    p += 46 + nl + xl + cl;
  }
  return {
    names: Object.keys(files),
    async text(name) {
      const f = files[name]; if (!f) return null;
      const s = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true), raw = u.subarray(s, s + f.size);
      return td.decode(f.method === 0 ? raw : await inflate(raw));
    },
  };
}

const colNo = (ref) => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0) - 64; if (k < 1 || k > 26) break; n = n * 26 + k; } return n - 1; };
const texts = (x) => { let s = ''; for (const m of x.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)) s += unxml(m[1]); return s; };

async function xlsxSheets(buf) {
  const z = await unzip(buf);
  const names = z.names.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/i.test(n)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  if (!names.length) throw new FileProblem('This is not an Excel order list. Drop in the my_orders file just as it downloaded.');
  const ss = [], sst = await z.text('xl/sharedStrings.xml');
  if (sst) for (const m of sst.matchAll(/<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)) ss.push(texts(m[1] || ''));
  const sheets = [];
  for (const n of names) {
    const xml = await z.text(n), rows = [];
    for (const r of xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const row = []; let next = 0;
      for (const c of (r[1] || '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = /\br="([A-Z]+)\d*"/.exec(c[1]), t = (/\bt="(\w+)"/.exec(c[1]) || [])[1], i = ref ? colNo(ref[1]) : next, body = c[2] || '';
        next = i + 1;
        if (t === 'inlineStr') { row[i] = texts(body); continue; }
        const val = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body);
        if (val) row[i] = t === 's' ? (ss[+val[1]] ?? '') : t === 'str' || t === 'd' || t === 'e' ? unxml(val[1]) : +val[1];
      }
      rows.push(row);
    }
    sheets.push(rows);
  }
  return sheets;
}

function csvRows(s) {
  s = s.replace(/^\uFEFF/, '');
  const head = s.slice(0, 2000), sep = (head.match(/\t/g) || []).length > (head.match(/,/g) || []).length ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

function money(x) {
  if (typeof x === 'number') return Number.isFinite(x) ? Math.round(x * 100) : null;
  let s = String(x ?? '').trim(); if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-|-$/.test(s);
  s = s.replace(/[$,\s()-]/g, '');
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Math.round(+s * 100) * (neg ? -1 : 1) : null;
}
function dayFrom(x) {
  let d = null;
  if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x ?? '').trim())) d = Math.floor(+x) - 25569;
  else {
    const s = String(x ?? '').trim(); let m;
    const make = (y, mo, da) => { const n = Date.UTC(y, mo - 1, da) / 864e5, t = new Date(n * 864e5); return t.getUTCMonth() === mo - 1 && t.getUTCDate() === da ? n : null; };
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:\D|$)/.exec(s))) d = make(+m[1], +m[2], +m[3]);
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\D|$)/.exec(s))) d = make(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
  }
  return d !== null && d >= day('1985-01-01') && d < day('2100-01-01') ? d : null;
}
// A one-way scramble, so order and customer numbers can be matched later without being saved.
function scramble(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const COLS = { n: 'order #', c: 'cpo', d: 'order date', s: 'status', t: 'type', e: 'event', f: 'order flag', u: 'cust #' };
const LABEL = { n: 'Order #', c: 'CPO', d: 'Order Date', s: 'Status', t: 'Type', e: 'Event', f: 'Order Flag', u: 'Cust #' };

// One file in, a list of orders out. Names, phones and addresses are never copied out of the file.
async function readFile(name, buf) {
  const u = new Uint8Array(buf);
  if (!u.length) throw new FileProblem('This file is empty. Export it again and drop in the new copy.');
  let sheets;
  if (u[0] === 0x50 && u[1] === 0x4b) sheets = await xlsxSheets(buf);
  else if (u[0] === 0xd0 && u[1] === 0xcf) throw new FileProblem('This is an old-style Excel file (.xls) or it has a password. Drop in the my_orders file just as it downloaded.');
  else if (u[0] === 0x25 && u[1] === 0x50) throw new FileProblem('This is a PDF. We need the file you get from the Export button.');
  else if (/\.(csv|txt|tsv)$/i.test(name)) sheets = [csvRows(new TextDecoder().decode(u))];
  else throw new FileProblem('This is not an order list. We need the my_orders file you get from the Export button.');

  let rows, head = -1, at;
  for (const s of sheets) {
    for (let i = 0; i < Math.min(s.length, 25) && head < 0; i++) {
      const h = Array.from(s[i] || [], norm);
      if (h.includes(COLS.c) && h.includes(COLS.d)) { rows = s; head = i; at = Object.fromEntries(Object.entries(COLS).map(([k, v]) => [k, h.indexOf(v)])); }
    }
    if (rows) break;
  }
  if (!rows) throw new FileProblem('This is a different list. We need the one from View My Orders, with columns named CPO and Order Date.');

  const orders = [], twins = {}, get = (r, k) => (at[k] < 0 ? '' : String(r[at[k]] ?? '').trim());
  let bad = 0;
  for (const r of rows.slice(head + 1)) {
    if (!r.some((x) => String(x ?? '').trim() !== '')) continue;
    const c = money(r[at.c]), d = dayFrom(r[at.d]);
    if (c === null || d === null) { bad++; continue; }
    const o = { d, c, x: /cancel|void/i.test(get(r, 's')) ? 1 : 0, t: get(r, 't').toUpperCase(), e: get(r, 'e').replace(/\s+/g, ' '), f: get(r, 'f').replace(/\s+/g, ' ') };
    const cust = get(r, 'u'), num = get(r, 'n');
    o.u = cust && cust !== '0' ? scramble('c' + cust) : '';
    if (num && num !== '0') o.n = scramble('o' + num);
    else { const k = [d, c, o.e, o.f, o.u].join('|'); twins[k] = (twins[k] || 0) + 1; o.n = scramble('r' + k + '|' + twins[k]); }
    orders.push(o);
  }
  if (!orders.length) throw new FileProblem(bad ? 'We could not read a date and amount on any row in this file.' : 'This list has no orders in it. Check the dates you picked and export again.');
  return { orders, bad, missing: Object.keys(COLS).filter((k) => at[k] < 0).map((k) => LABEL[k]) };
}

// Newer files win when the same order is in two files.
function merge(old, add) {
  const m = new Map(old.map((o) => [o.n, o])); let same = 0, changed = 0, fresh = 0;
  for (const o of add) {
    const was = m.get(o.n);
    if (!was) fresh++; else { same++; if (was.c !== o.c || was.x !== o.x || was.d !== o.d) changed++; }
    m.set(o.n, o);
  }
  return { orders: [...m.values()], same, changed, fresh };
}

// ---------- Sorting orders ----------
const SOURCES = [['show', 'Shows'], ['mall', 'Malls'], ['event', 'Service events'], ['call', 'Service calls'], ['gift', 'Other business gifts'], ['realtor', 'Other realtor gifts'], ['reorder', 'Reorders'], ['other', 'Everything else']];
const NAME = Object.fromEntries(SOURCES);
const eventId = (o) => (/^\s*(\d+)\s*-/.exec(o.e) || [])[1] || o.e;
const eventName = (o) => o.e.replace(/^\s*\d+\s*-\s*/, '').trim();
const noName = (o) => !eventName(o) || /unknown event/i.test(o.e);
// Orders don't say "mall", so a mall is known by its name. These words matched all 46 malls, and nothing else, in a list of 1,171 real events.
const MALL = /\bmalls?\b|\bkiosk\b|galleria|fashion (square|center|centre)|\btowne? (center|centre)\b|\boutlets?\b|shopping (center|centre)|scottsdale quarter|kierland/i;
const isMall = (o) => MALL.test(eventName(o)) && (/\bmalls?\b/i.test(eventName(o)) || !/festival|\bfair\b|\bexpo\b|\bshow\b|\bart\b/i.test(eventName(o)));
function source(o) {
  if (/service\s*(?:&|and|\+|\/)?\s*sales|service event/i.test(eventName(o))) return 'event';
  if (o.e) return isMall(o) ? 'mall' : 'show';
  if (/^service call/i.test(o.f)) return 'call';
  if (o.t === 'BIZ') return 'gift';
  if (o.t === 'RLT') return 'realtor';
  if (/^(booth|event)/i.test(o.f)) return 'show';
  if (/re-?order/i.test(o.f)) return 'reorder';
  return 'other';
}
// The same show has a new number every year, so shows are matched by name, without dates in the name.
const showKey = (o) => eventName(o).toLowerCase().replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ').replace(/\b(19|20)\d\d\b/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

const sum = (a) => a.reduce((s, o) => s + o.c, 0);
const paid = (a) => a.filter((o) => o.c > 0);
const tally = (a) => { const n = paid(a).length, sold = sum(a); return { sold, n, avg: n ? sold / n : 0 }; };
const SIZES = [['Under $500', 0, 5e4], ['$500 to $999', 5e4, 1e5], ['$1,000 to $1,999', 1e5, 2e5], ['$2,000 to $2,999', 2e5, 3e5], ['$3,000 or more', 3e5, Infinity]];
const SEASONS = ['January to April', 'May to August', 'September to December'];

function monthOf(d, y) { const s = iso(d), cy = +s.slice(0, 4); return cy < y ? 0 : cy > y ? 11 : +s.slice(5, 7) - 1; }

function events(list) {
  const m = new Map();
  for (const o of list) {
    if (noName(o)) continue;
    const k = showKey(o) || eventName(o);
    if (!m.has(k)) m.set(k, { key: k, name: eventName(o), src: source(o), ids: new Set(), list: [], d: o.d });
    const g = m.get(k); g.list.push(o); g.ids.add(eventId(o)); g.d = Math.min(g.d, o.d);
  }
  return [...m.values()].map((g) => ({ key: g.key, name: g.name, src: g.src, times: g.ids.size, first: g.d, ...tally(g.list) })).filter((g) => g.n).sort((a, b) => b.sold - a.sold || (a.name < b.name ? -1 : 1));
}

function year(all, y, today, cut) {
  const s = yearStart(y), end = yearEnd(y);
  let L = all.filter((o) => o.d >= s && o.d <= end);
  if (cut !== undefined) L = L.filter((o) => o.d - s <= cut);
  const P = paid(L), w1 = weekOne(y), weeks = Array(weekCount(y)).fill(0), months = Array(12).fill(0);
  for (const o of L) { weeks[Math.floor((o.d - w1) / 7)] += o.c; months[monthOf(o.d, y)] += o.c; }
  const by = {}; for (const [k] of SOURCES) by[k] = tally(L.filter((o) => source(o) === k));
  const good = P.filter((o) => !o.x), cust = new Map();
  for (const o of good) if (o.u) cust.set(o.u, (cust.get(o.u) || 0) + 1);
  const flag = (re) => tally(L.filter((o) => re.test(o.f)));
  const first = L.length ? L.reduce((m, o) => Math.min(m, o.d), Infinity) : null, last = L.length ? L.reduce((m, o) => Math.max(m, o.d), -Infinity) : null;
  const going = today >= s && today <= end;
  return {
    y, start: s, end, weekOne: w1, first, last, going, short: !going && last !== null && last < end - 28,
    ...tally(L), weeks, months, seasons: SEASONS.map((name, i) => ({ name, sold: months.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0) })),
    by, gifts: tally(L.filter((o) => o.t === 'BIZ')), realtor: tally(L.filter((o) => o.t === 'RLT')),
    sizes: SIZES.map(([name, lo, hi]) => ({ name, ...tally(P.filter((o) => o.c >= lo && o.c < hi)) })),
    top: good.slice().sort((a, b) => b.c - a.c).slice(0, 10).map((o) => ({ c: o.c, d: o.d, src: source(o), type: o.t })),
    dead: tally(L.filter((o) => o.x)), zero: L.length - P.length,
    events: events(L), newC: flag(/\bnew\b/i), again: flag(/re-?order/i),
    cust, custN: cust.size, twice: [...cust.values()].filter((n) => n > 1).length,
    noFlag: P.filter((o) => !o.f).length, noEvent: P.filter((o) => source(o) === 'show' && noName(o)).length,
    malls: events(L).filter((e) => e.src === 'mall').map((e) => e.name),
  };
}

function review(all, focus, today) {
  const ys = [...new Set(all.map((o) => yearOf(o.d)))].sort((a, b) => a - b);
  const years = ys.map((y) => year(all, y, today)).filter((v) => v.n);
  if (!years.length) return null;
  // Open on the newest year with at least 8 weeks in it, so a few January orders don't hide last year.
  const pick = years.find((v) => v.y === focus) || [...years].reverse().find((v) => v.last - v.start >= 56) || years[years.length - 1];
  const full = years.find((v) => v.y === pick.y - 1) || null;
  // A year that isn't over is compared with the same stretch of the year before.
  const prev = full && pick.going ? year(all, pick.y - 1, today, pick.last - pick.start) : full;
  const before = new Set(); for (const v of years) if (v.y < pick.y) for (const u of v.cust.keys()) before.add(u);
  const back = [...pick.cust.keys()].filter((u) => before.has(u)).length;
  return { years, now: pick, prev: prev && prev.n ? prev : null, sofar: pick.going, before: before.size, back, away: before.size - back };
}

// ---------- Finding the points to talk about ----------
const usd = (c) => (c < 0 ? '−' : '') + '$' + Math.round(Math.abs(c) / 100).toLocaleString('en-US');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
const many = (n, one, more) => n.toLocaleString('en-US') + ' ' + (n === 1 ? one : more || one + 's');
const quiet = (v) => { const end = v.going ? Math.floor((v.last - v.weekOne) / 7) + 1 : v.weeks.length; return v.weeks.slice(0, end).filter((x) => x <= 0).length; };

// Up to three things to work on. Each is a plain rule on the numbers, most important first.
function workOn(R) {
  const v = R.now, p = R.prev, out = [], add = (t, d) => out.push({ t, d });
  if (p && !p.short) {
    const drop = SOURCES.filter(([k]) => k !== 'other').map(([k, name]) => ({ k, name, diff: v.by[k].sold - p.by[k].sold, a: p.by[k], b: v.by[k] })).sort((a, b) => a.diff - b.diff)[0];
    if (drop.diff < 0 && -drop.diff >= p.sold * 0.03) add(`Win back your ${drop.name.toLowerCase().replace(/^other /, '')}`, `They sold ${usd(-drop.diff)} less than in ${p.y}, with ${many(drop.b.n, 'order')} against ${drop.a.n.toLocaleString('en-US')}. What did you do in ${p.y} that you stopped doing?`);
    if (v.avg < p.avg * 0.95) add('Raise your average order', `It went from ${usd(p.avg)} to ${usd(v.avg)}. Getting back to ${usd(p.avg)} on the same ${many(v.n, 'order')} would add ${usd((p.avg - v.avg) * v.n)}.`);
  }
  if (R.away >= 10) add('Call the customers who went quiet', `${many(R.away, 'customer')} from the earlier years you loaded didn’t order in ${v.y}. ${many(R.back, 'customer')} did come back. Who could you call first?`);
  else if (!R.before && v.custN >= 20) add('Call this year’s buyers again', `${many(v.custN - v.twice, 'customer')} out of ${v.custN.toLocaleString('en-US')} ordered only once in ${v.y}. Who already owns CUTCO and would be glad to hear from you?`);
  const q = quiet(v);
  if (q >= 4) add('Fill the empty weeks', `${many(q, 'week')} had no sales at all. One average order in each would have added ${usd(q * v.avg)}. What could go in those weeks next time?`);
  const ev = v.events;
  if (v.top[0] && v.top[0].c >= v.sold * 0.05) add('Plan for your biggest order', `One order made ${pct(v.top[0].c, v.sold)} of your year (${usd(v.top[0].c)}). What will take its place if it doesn’t repeat?`);
  if (v.noFlag >= v.n * 0.1) add('Tag every order', `${many(v.noFlag, 'order')} had no Order Flag, so this page can’t say where they came from. Pick a flag each time you enter an order.`);
  const best = v.weeks.slice().sort((a, b) => b - a)[0];
  // Never judge the smallest events: a tiny total is usually a reorder tagged to an old show (Alan, 2026-12-30).
  if (out.length < 3 && ev.length >= 4) add('Lock in your biggest shows', `${ev[0].name} led the year at ${usd(ev[0].sold)}, then ${ev[1].name} at ${usd(ev[1].sold)}. Are the ones you want back on your ${v.y + 1} calendar?`);
  if (out.length < 3 && best > 0) { const i = v.weeks.indexOf(best); add('Repeat your best week', `The week of ${nice(v.weekOne + i * 7)} sold ${usd(best)}. What made it work, and where can you do it again?`); }
  return out.slice(0, 3);
}
const nice = (d, yr) => new Date(d * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', ...(yr ? { year: 'numeric' } : {}) });

const api = { day, iso, yearStart, yearEnd, yearOf, weekOne, weekCount, datesKnown, FileProblem, readFile, merge, source, SOURCES, NAME, SIZES, SEASONS, review, year, workOn, usd, pct, many, quiet, nice, money, dayFrom, scramble };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CYR = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
