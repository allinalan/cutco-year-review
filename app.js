// The page. All the math is in engine.js.
(function () {
'use strict';
const plain = (n) => n.toLowerCase().replace(/^other /, '').replace(' (no event tagged)', ' with no event tagged');
const E = window.CYR, $ = (i) => document.getElementById(i), { usd, pct, many, nice } = E;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => n.toLocaleString('en-US');
const today = () => { const t = new Date(); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5; };
const KEY = 'cutco-year-review', SAVE = 1;
let S = { orders: [], goals: {}, name: '' }, focus, example = false, notes = [], savedOk = true;

// ---------- Saving in this browser ----------
const pack = () => ({ app: KEY, v: SAVE, name: S.name, goals: S.goals, orders: S.orders.map((o) => [o.n, o.d, o.c, o.x, o.t, o.e, o.f, o.u]) });
function unpack(j) {
  if (!j || j.app !== KEY || !Array.isArray(j.orders)) throw new E.FileProblem('This is not a saved copy from this page.');
  const str = (x) => (typeof x === 'string' ? x : '');
  const orders = j.orders.filter((r) => Array.isArray(r) && str(r[0]) && Number.isInteger(r[1]) && r[1] > 0 && r[1] < 47482 && Number.isInteger(r[2])).map((r) => ({ n: r[0], d: r[1], c: r[2], x: r[3] ? 1 : 0, t: str(r[4]), e: str(r[5]), f: str(r[6]), u: str(r[7]) }));
  if (orders.length !== j.orders.length) throw new E.FileProblem('This saved copy is damaged, so it was not opened. Drop in your my_orders files instead.');
  const goals = {}; for (const [y, g] of Object.entries(j.goals || {})) if (/^\d{4}$/.test(y) && Number.isFinite(g) && g > 0) goals[y] = g;
  return { orders, goals, name: str(j.name).slice(0, 60) };
}
function save() {
  if (example) return;
  try { localStorage.setItem(KEY, JSON.stringify(pack())); savedOk = true; } catch (e) { savedOk = false; }
}
function load() {
  let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { savedOk = false; }
  if (!raw) return;
  try { S = unpack(JSON.parse(raw)); } catch (e) { notes = [['bad', 'Your saved review could not be opened. Drop your files in again to rebuild it.']]; }
}

// ---------- Taking in files ----------
async function take(list) {
  const files = [...list].sort((a, b) => a.lastModified - b.lastModified); if (!files.length) return;
  notes = [['', 'Reading your files…']]; drawNotes();
  const got = []; let base = example ? { orders: [], goals: {}, name: '' } : S, orders = base.orders, any = false;
  for (const f of files) {
    try {
      if (f.size > 40e6) throw new E.FileProblem('This file is far bigger than an order list should be, so it was not opened.');
      if (/\.json$/i.test(f.name)) {
        let j; try { j = JSON.parse(await f.text()); } catch (e) { throw new E.FileProblem('This is not a saved copy from this page.'); }
        const b = unpack(j), m = E.merge(orders, b.orders); orders = m.orders; base = { ...base, goals: { ...base.goals, ...b.goals }, name: base.name || b.name }; any = true;
        got.push(['ok', `${f.name}: your saved copy is open, with ${many(b.orders.length, 'order')}.`]); continue;
      }
      const r = await E.readFile(f.name, await f.arrayBuffer()), m = E.merge(orders, r.orders); orders = m.orders; any = true;
      const days = r.orders.map((o) => o.d), lo = days.reduce((a, b) => Math.min(a, b)), hi = days.reduce((a, b) => Math.max(a, b));
      got.push(['ok', `${f.name}: ${many(r.orders.length, 'order')} (counting $0 ones), ${nice(lo, 1)} to ${nice(hi, 1)}.`, lo, hi]);
      if (m.same) got.push(['', `${many(m.same, 'order')} in ${f.name} ${m.same === 1 ? 'was' : 'were'} already here, so ${m.same === 1 ? 'it is' : 'they are'} counted once.${m.changed ? ` ${many(m.changed, 'order')} had changed, and the newer file was used.` : ''}`]);
      if (r.bad) got.push(['bad', `${many(r.bad, 'row')} in ${f.name} had no date or amount we could read, so ${r.bad === 1 ? 'it was' : 'they were'} left out.`]);
      const miss = r.missing.filter((c) => c !== 'Order #');
      if (r.missing.includes('Order #')) got.push(['bad', `${f.name} has no Order # column, so orders in two files can’t always be spotted. Don’t load the same dates twice.`]);
      if (miss.length) got.push(['bad', `${f.name} is missing ${miss.join(', ')}. The parts of the review that need ${miss.length === 1 ? 'it' : 'them'} will be off. Export it again without removing columns.`]);
    } catch (e) {
      got.push(['bad', `${f.name}: ${e instanceof E.FileProblem ? e.message : 'We could not read this file. Export it again and drop in the new copy.'}`]);
      if (!(e instanceof E.FileProblem)) console.error(e);
    }
  }
  if (any) { S = { ...base, orders }; example = false; focus = undefined; save(); try { navigator.storage?.persist?.(); } catch (e) { /* fine without it */ } }
  // Many good files get one line, so problems stand out.
  const good = got.filter((g) => g[2]);
  if (good.length > 2) { const at = got.indexOf(good[0]); got.splice(at, 0, ['ok', `${good.length} files read, from ${nice(Math.min(...good.map((g) => g[2])), 1)} to ${nice(Math.max(...good.map((g) => g[3])), 1)}.`]); }
  notes = good.length > 2 ? got.filter((g) => !g[2]) : got; draw();
  if (any) scrollTo({ top: 0 });
}
const drawNotes = () => { $('msgs').innerHTML = notes.length ? `<ul class="wrap msgs">${notes.map(([k, t]) => `<li class="${k}">${k === 'bad' ? '<b>Check this:</b> ' : ''}${esc(t)}</li>`).join('')}</ul>` : ''; };

// ---------- Small pieces ----------
const tiny = (c) => { const n = Math.round(c / 100); return Math.abs(n) >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e4 ? '$' + Math.round(n / 1e3) + 'K' : usd(c); };
const change = (a, b) => (b <= 0 ? '' : a === b ? 'the same as' : `${pct(Math.abs(a - b), b)} ${a > b ? 'above' : 'below'}`);
const cols = (vals, years, on, h, f) => { const top = Math.max(...vals, 1); return `<div class="cols" style="--c:${vals.length}">${vals.map((v, i) => `<div${years[i] === on ? ' class="n"' : ''}><b>${f(v)}</b><i style="height:calc(var(--h,1)*${Math.max(0, (v / top) * h)}px)"></i>${vals.length > 5 ? '’' + String(years[i]).slice(2) : years[i]}</div>`).join('')}</div>`; };
const bars = (rows, top) => `<ul class="rows">${rows.map((r) => `<li><div class="top"><b>${esc(r.name)}</b><span>${esc(r.note)}</span></div><div class="bar">${(r.parts || [['', r.a]]).map(([c, x]) => `<i${c && ` class="${c}"`} style="width:${Math.max(0, (x / top) * 72)}%"></i>`).join('')}${usd(r.a)}</div>${r.split ? `<p class="split">${r.split}</p>` : ''}${r.b == null ? '' : `<div class="bar old"><i style="width:${Math.max(0, (r.b / top) * 72)}%"></i>${usd(r.b)}</div>`}</li>`).join('')}</ul>`;
const key = (R) => (R.prev ? `<div class="key"><span>${R.now.y}</span><span class="o">${R.prev.y}${R.sofar ? ', same dates' : ''}</span></div>` : '');

// ---------- The review ----------
function checks(R) {
  const v = R.now, out = [];
  if (R.sofar) out.push(`${v.y} isn’t over yet. This shows it through ${nice(v.last)}${R.prev ? `, next to the same dates in ${R.prev.y}` : ''}.`);
  for (const y of R.years) if (y.short) out.push(`Your ${y.y} orders stop on ${nice(y.last)}. If you sold after that, export ${y.y} again through ${E.iso(y.end)}.`);
  for (let i = 1; i < R.years.length; i++) if (R.years[i].y - R.years[i - 1].y > 1) out.push(`There are no orders between ${R.years[i - 1].y} and ${R.years[i].y}. If you sold then, add ${R.years[i].y - R.years[i - 1].y === 2 ? 'that year' : 'those years'} too.`);
  for (const y of R.years) if (y.first - y.start > 60 && y !== R.years[0]) out.push(`Your ${y.y} orders don’t start until ${nice(y.first)}. If you sold before that, export ${y.y} again from ${E.iso(y.start)}.`);
  if (R.years[0].first - R.years[0].start > 60) out.push(`Your ${R.years[0].y} orders start on ${nice(R.years[0].first)}. That’s fine if you started then. If not, export it again from ${E.iso(R.years[0].start)}.`);
  if (v.dead.n) out.push(`${many(v.dead.n, 'cancelled or voided order')} in ${v.y}, worth ${usd(v.dead.sold)}, ${v.dead.n === 1 ? 'is' : 'are'} left out of every number here.`);
  if (v.noFlag) out.push(`${many(v.noFlag, 'order')} in ${v.y} ${v.noFlag === 1 ? 'has' : 'have'} no Order Flag. ${v.noFlag === 1 ? 'It’s' : 'They’re'} in your total, but may sit under “Portal and other.”`);
  if (v.noEvent) out.push(`${many(v.noEvent, 'show order')} in ${v.y} ${v.noEvent === 1 ? 'has' : 'have'} no event name. ${v.noEvent === 1 ? 'It counts' : 'They count'} as show sales, but ${v.noEvent === 1 ? 'isn’t' : 'aren’t'} in the list of shows.`);
  return out;
}

function headline(R) {
  const v = R.now, p = R.prev, g = S.goals[v.y];
  let lead = '';
  if (p) {
    const d = v.sold - p.sold, moves = E.SOURCES.map(([k, n]) => [plain(n), v.by[k].sold - p.by[k].sold]).sort((a, b) => b[1] - a[1]), up = moves[0], dn = moves[moves.length - 1];
    lead = `That’s ${change(v.sold, p.sold)} ${R.sofar ? 'the same dates in ' : ''}${p.y}, ${d < 0 ? 'down' : 'up'} ${usd(Math.abs(d))}.`;
    if (up[1] > 0) lead += ` The biggest gain was ${esc(up[0])}, up ${usd(up[1])}.`;
    if (dn[1] < 0) lead += ` The biggest drop was ${esc(dn[0])}, down ${usd(-dn[1])}.`;
  } else { const t = E.SOURCES.map(([k, n]) => [plain(n), v.by[k].sold]).sort((a, b) => b[1] - a[1])[0]; lead = `Most of it came from ${esc(t[0])}: ${usd(t[1])}, or ${pct(t[1], v.sold)}.`; }
  const best = Math.max(...v.weeks), wi = v.weeks.indexOf(best);
  return `<header><div class="wrap">
  ${example ? '<p class="exh">Example with made-up numbers</p>' : `<label class="who" for="name"><span class="hide">Your name</span><input id="name" maxlength="60" placeholder="Add your name" value="${esc(S.name)}" autocomplete="off"></label>`}
  <h1>${usd(v.sold)} sold in ${v.y}${R.sofar ? ' so far' : ''}${g ? `, ${pct(v.sold, g * 100)} of goal` : ''}</h1>
  <p class="lead">${lead}</p>
  <div class="figs">
    <div><b>${num(v.n)}</b><span>orders</span><small>${p ? `${num(p.n)} in ${p.y}` : 'not counting $0 orders'}</small></div>
    <div><b>${usd(v.avg)}</b><span>average order</span><small>${p ? `${usd(p.avg)} in ${p.y}` : 'per paid order'}</small></div>
    <div><b>${usd(best)}</b><span>best week</span><small>week of ${nice(v.weekOne + wi * 7)}</small></div>
    <div><b>${num(v.custN)}</b><span>customers</span><small>${v.twice ? `${num(v.twice)} bought more than once` : 'each bought once'}</small></div>
  </div></div></header>`;
}

function sources(R) {
  const v = R.now, p = R.prev, list = E.SOURCES.map(([k, name]) => ({ k, name, a: v.by[k], b: p ? p.by[k] : null })).filter((r) => r.a.n || (r.b && r.b.n)).sort((x, y) => (x.k === 'other') - (y.k === 'other') || y.a.sold - x.a.sold);
  const top = Math.max(...list.flatMap((r) => [r.a.sold, r.b ? r.b.sold : 0]), 1), big = list.filter((r) => r.k !== 'other')[0] || list[0];
  const gift = (name, a, b) => (a.n || (b && b.n) ? `<div><dt>${name}: ${usd(a.sold)}</dt><dd>${many(a.n, 'order')}${b ? `. In ${p.y}: ${usd(b.sold)} from ${num(b.n)}` : ''}.</dd></div>` : '');
  const gifts = gift('Business gifts', v.gifts, p && p.gifts) + gift('Realtor gifts', v.realtor, p && p.realtor);
  return `<div><h2>${esc(big.name)} made ${pct(big.a.sold, v.sold)} of your sales</h2>${key(R)}
  ${bars(list.map((r) => ({ name: r.name, note: `${many(r.a.n, 'order')}, ${usd(r.a.avg)} average`, a: r.a.sold, b: r.b ? r.b.sold : null })), top)}
  <p class="note"><b>This part is only as accurate as your tags.</b> Orders never tagged to an event or service call usually land in “${E.NAME.fresh},” “${E.NAME.reorder}” or “${E.NAME.other}.” Your total still counts them.</p>
  ${v.malls.length ? `<p class="note">Malls are events with a mall’s name: ${esc(v.malls.slice(0, 6).join(', '))}${v.malls.length > 6 ? `, and ${v.malls.length - 6} more` : ''}.</p>` : ''}
  </div><div>${people(R)}${gifts ? `<h2 class="gap">All your gift orders</h2><dl class="facts">${gifts}</dl><p class="note">These count every order typed as a business or realtor gift, wherever you sold it. Gifts sold at a show or on a service call are also inside those bars. “Other” gifts are the rest.</p>` : ''}</div>`;
}

function people(R) {
  const v = R.now, p = R.prev, f = [];
  const tagged = v.newC.n + v.again.n;
  if (tagged) f.push([`${pct(v.newC.n, tagged)} new, ${pct(v.again.n, tagged)} reorder`, `Of the ${num(tagged)} orders tagged one or the other. New customers averaged ${usd(v.newC.avg)} and reorders averaged ${usd(v.again.avg)}.${p && p.newC.n + p.again.n ? ` In ${p.y}, ${pct(p.newC.n, p.newC.n + p.again.n)} were new.` : ''}`]);
  if (v.custN) f.push([`${many(v.twice, 'customer')} bought more than once`, `That’s ${pct(v.twice, v.custN)} of the ${num(v.custN)} people who ordered in ${v.y}.`]);
  if (R.before) f.push([`${many(R.back, 'customer')} came back from earlier years`, `Another ${num(R.away)} who bought in the earlier years you loaded didn’t order in ${v.y}.`]);
  return f.length ? `<h2>Who bought from you</h2><dl class="facts">${f.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>` : '';
}

function weeks(R) {
  const v = R.now, W = v.weeks, top = Math.max(...W, 1), rank = W.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(0, 5).filter((x) => x[0] > 0), hot = new Set(rank.map((x) => x[1])), share = pct(rank.reduce((a, x) => a + x[0], 0), v.sold), q = E.quiet(v);
  const lab = (i) => `${nice(v.weekOne + i * 7)} to ${nice(v.weekOne + i * 7 + 6)}`, M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  return `<section><div class="wrap"><h2>Your five best weeks made ${share} of the year</h2>
  <p class="sub">Each bar is one Vector week, Tuesday to Monday. The five biggest are orange. ${q ? `${many(q, 'week')} had no sales.` : 'You sold something every week.'}</p>
  <div id="weeks" role="img" aria-label="Bar chart of sales by week. The biggest was ${lab(rank[0] ? rank[0][1] : 0)} at ${usd(top)}. All weeks are in the table below.">${W.map((x, i) => `<i class="${hot.has(i) ? 'hot' : ''}" data-t="${lab(i)}: ${usd(x)}" style="height:${Math.max(0, (x / top) * 100)}%"></i>`).join('')}<div id="tip" hidden></div></div>
  <div id="axis" aria-hidden="true">${M.map((m) => `<span>${m[0]}</span>`).join('')}</div>
  <div id="months">${v.months.map((x, i) => `<div>${M[i]}<b>${tiny(x)}</b></div>`).join('')}</div>
  <details><summary>See every week as a list</summary><div class="weeklist">${W.map((x, i) => `<div><span>${lab(i)}</span><b>${usd(x)}</b></div>`).join('')}</div></details></div></section>`;
}

function campaigns(R) {
  const v = R.now, p = R.prev, C = v.campaigns, best = [...C].sort((a, b) => b.sold - a.sold)[0], md = (d) => new Date(d * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  const list = E.SOURCES.filter(([k]) => v.by[k].n || (p && p.by[k].n)).sort(([a], [b]) => (a === 'other') - (b === 'other') || v.by[b].sold - v.by[a].sold);
  const cell = (f) => C.map((c, i) => `<td>${i < v.begun ? `<b>${usd(f(c))}</b>${p ? `<small>${usd(f(p.campaigns[i]))}</small>` : ''}` : '–'}</td>`).join('');
  return `<section class="camps"><div class="wrap"><h2>${v.begun > 1 ? `${best.name} was your biggest at ${usd(best.sold)}` : 'Your sales by campaign'}</h2>
  <p class="sub">What each kind of sale brought in.${p ? ` The gray number is ${p.y}${R.sofar ? ', same dates' : ''}.` : ''}</p>
  <table><thead><tr><td><span class="hide">Where it came from</span></td>${C.map((c) => `<th scope="col"><b>${c.name}</b><small>${md(c.from)} to ${md(c.to)}</small></th>`).join('')}</tr></thead>
  <tbody>${list.map(([k, name]) => `<tr><th scope="row">${name}</th>${cell((c) => c.by[k].sold)}</tr>`).join('')}<tr class="all"><th scope="row">All sales</th>${cell((c) => c.sold)}</tr>
  <tr class="share"><th scope="row">Share of the year</th>${C.map((c, i) => `<td>${i < v.begun ? pct(c.sold, v.sold) : '–'}</td>`).join('')}</tr></tbody></table></div></section>`;
}

// How one show's sales split between the booth and outside it. An older file with no Order Flag column gets no split at all.
const marked = (e) => e.at.booth.n + e.at.look.n + e.at.call.n > 0;
function split(e) {
  const { booth, look, call, none } = e.at, out = look.sold + call.sold, how = [look.n && many(look.n, 'free look'), call.n && many(call.n, 'service call')].filter(Boolean).join(', ');
  const say = [booth.n && `Booth ${usd(booth.sold)}`, how && `outside the booth <b>${usd(out)}</b> (${how})`, none.n && `not marked ${usd(none.sold)}`].filter(Boolean).join(', ');
  return { parts: [['', booth.sold], ['out', out], ['un', none.sold]].filter(([, x]) => x > 0), split: booth.n && !how && !none.n ? 'All at the booth' : say[0].toUpperCase() + say.slice(1) };
}

// Only the biggest are listed. A tiny total is usually a reorder tagged to an old show, so it says nothing about the show.
function shows(R) {
  const v = R.now, ev = v.events; if (!ev.length) return '';
  // One or two orders last year is likely a reorder, not a show, so there's nothing fair to compare with.
  const old = new Map((R.prev ? R.prev.events : []).filter((e) => e.n > 2).map((e) => [e.key, e])), hi = ev.slice(0, 8), top = Math.max(...hi.flatMap((e) => [e.sold, old.has(e.key) ? old.get(e.key).sold : 0]), 1), places = hi.some(marked);
  const row = (e) => ({ name: e.name, note: `${many(e.n, 'order')}${e.times > 1 ? `, ${e.times} dates` : ''}`, a: e.sold, b: old.has(e.key) ? old.get(e.key).sold : null, ...(places ? split(e) : {}) });
  const all = ev.reduce((a, e) => a + e.sold, 0), share = pct(hi.reduce((a, e) => a + e.sold, 0), all), any = hi.some((e) => old.has(e.key)), mid = Math.ceil(hi.length / 2);
  return `<section class="shows"><div class="wrap"><h2>${ev.length > hi.length ? `Your ${hi.length} biggest shows and events made ${share} of event sales` : 'Your biggest shows and events'}</h2>
  <p class="sub">Shows, malls and service events, ranked by sales. Ones with the same name are added up.</p>${places ? `<div class="key"><span>At the booth</span><span class="x">Outside the booth</span>${hi.some((e) => e.at.none.n) ? '<span class="u">Not marked</span>' : ''}${any ? `<span class="o">${R.prev.y} total${R.sofar ? ', same dates' : ''}</span>` : ''}</div>` : any ? key(R) : ''}
  <div class="two"><div>${bars(hi.slice(0, mid).map(row), top)}</div><div>${hi.length > mid ? bars(hi.slice(mid).map(row), top) : ''}</div></div>
  <p class="note">${places ? 'Outside the booth only counts orders tagged to the show. ' : ''}Reorders tagged to a show count in its total.</p></div></section>`;
}

function byYear(R) {
  const Y = R.years, on = R.now.y, ys = Y.map((v) => v.y); if (Y.length < 2) return `<section class="screen"><div class="wrap"><h2>Add another year to compare</h2><p class="sub">Drop in the export for ${on - 1} and this page will show what went up and what went down.</p></div></section>`;
  const full = Y.filter((v) => !v.going), best = [...(full.length ? full : Y)].sort((a, b) => b.sold - a.sold)[0];
  const small = [['Average order', (v) => v.avg, usd], ['Shows', (v) => v.by.show.sold, tiny], ['Malls', (v) => v.by.mall.sold, tiny], ['Service events', (v) => v.by.event.sold, tiny], ['Service calls', (v) => v.by.call.sold, tiny]].filter(([, f]) => Y.some((v) => f(v) > 0));
  const Z = Y.slice(-6), short = (g) => (g === usd ? (x) => num(Math.round(x / 100)) : (x) => tiny(x).replace('$', ''));
  const part = Y.filter((v) => v.going || v.short).map((v) => v.y);
  return `<section class="byyear"><div class="wrap"><h2>${best.y} is your best year at ${usd(best.sold)}</h2>${part.length ? `<p class="sub">${part.join(' and ')} ${part.length > 1 ? 'are' : 'is'} not a full year.</p>` : ''}
  <div class="big">${cols(Y.map((v) => v.sold), ys, on, 130, tiny)}</div><div class="years${small.length > 4 ? ' five' : ''}${Z.length > 4 ? ' many' : ''}">${small.map(([t, f, g]) => `<div><h3>${t}</h3>${cols(Z.map(f), ys.slice(-6), on, 84, Z.length > 4 ? short(g) : g)}</div>`).join('')}</div></div></section>`;
}

function sizeTop(R) {
  const Y = R.years.slice(-6), v = R.now, h = (cap) => `<thead><tr><td><span class="hide">${cap}</span></td>${Y.map((y) => `<th scope="col"${y === v ? ' class="n"' : ''}>${Y.length > 4 ? `<span class="hide">20</span><span aria-hidden="true">’</span>${String(y.y).slice(2)}` : y.y}</th>`).join('')}</tr></thead>`;
  const c = (y, t) => `<td${y === v ? ' class="n"' : ''}>${t}</td>`, sm = (y) => y.top.reduce((a, o) => a + o.c, 0), big = v.sizes[3].n + v.sizes[4].n, bigS = v.sizes[3].sold + v.sizes[4].sold;
  const D = Y.length > 3 ? (x) => num(Math.round(x / 100)) : usd, from = {}; for (const o of v.top) { const n = o.type === 'BIZ' ? 'business gifts' : o.type === 'RLT' ? 'realtor gifts' : plain(E.NAME[o.src]); from[n] = (from[n] || 0) + 1; }
  const line = Object.entries(from).sort((a, b) => b[1] - a[1]).map(([n, k]) => `${n} (${k})`).join(', ');
  return `<section class="sizes"><div class="wrap two"><div><h2>${big ? `Orders of $2,000 or more made ${pct(bigS, v.sold)} of sales` : 'Your orders by size'}</h2><p class="sub">Number of orders by size.${big ? ` In ${v.y}, ${many(big, 'order')} hit $2,000. That’s ${pct(big, v.n)} of your orders.` : ''}</p>
  <div class="scroll"><table>${h('Order size')}<tbody>${v.sizes.map((s, i) => `<tr><th scope="row">${s.name}</th>${Y.map((y) => c(y, num(y.sizes[i].n))).join('')}</tr>`).join('')}<tr class="all"><th scope="row">All orders</th>${Y.map((y) => c(y, num(y.n))).join('')}</tr></tbody></table></div></div>
  <div><h2>Your top ${v.top.length === 1 ? 'order' : v.top.length + ' orders'} made ${pct(sm(v), v.sold)} of sales</h2><p class="sub">In ${v.y} they came from ${esc(line)}.${Y.length > 3 ? ' Amounts are in dollars.' : ''}</p>
  <div class="scroll"><table class="ten">${h('Rank')}<tbody>${v.top.map((_, i) => i).concat(Array.from({ length: Math.max(0, Math.max(...Y.map((y) => y.top.length)) - v.top.length) }, (_, i) => i + v.top.length)).map((i) => `<tr><th scope="row">${i + 1}</th>${Y.map((y) => c(y, y.top[i] ? D(y.top[i].c) : '')).join('')}</tr>`).join('')}<tr class="all"><th scope="row">Total</th>${Y.map((y) => c(y, D(sm(y)))).join('')}</tr></tbody></table></div></div></div></section>`;
}

function goal(R) {
  const v = R.now, ny = R.sofar ? v.y : v.y + 1;
  const f = (y, l) => `<div class="field"><label for="g${y}">${l}</label><div class="money"><span aria-hidden="true">$</span><input id="g${y}" data-goal="${y}" inputmode="numeric" autocomplete="off" placeholder="0" value="${S.goals[y] ? num(S.goals[y]) : ''}"></div></div>`;
  return `<section class="goal"><div class="wrap"><h2>Set your ${ny} goal</h2><p class="sub">Type a number and see what it takes each week.</p><div class="two"><div class="fields">${f(v.y, `Your ${v.y} goal${R.sofar ? '' : ', if you had one'}`)}${R.sofar ? '' : f(ny, `Your ${ny} goal`)}</div><div id="plan" aria-live="polite">${plan(R)}</div></div></div></section>`;
}
function plan(R) {
  const v = R.now, ny = R.sofar ? v.y : v.y + 1, g = (S.goals[ny] || 0) * 100, a = [];
  if (!R.sofar && S.goals[v.y]) { const d = v.sold - S.goals[v.y] * 100; a.push([`${v.y}: ${pct(v.sold, S.goals[v.y] * 100)} of goal`, d >= 0 ? `You beat it by ${usd(d)}.` : `You were ${usd(-d)} short.`]); }
  if (g && R.sofar) {
    const left = Math.max(0, g - v.sold), wk = Math.max(1, Math.ceil((v.end - Math.max(v.last, today()) + 1) / 7));
    a.push(left ? [`${usd(left / wk)} a week to get there`, `${usd(left)} to go with ${many(wk, 'week')} left. At your ${usd(v.avg)} average, that’s about ${many(Math.ceil(left / v.avg / wk), 'order')} a week.`] : ['Goal reached', `You’re ${usd(v.sold - g)} past it.`]);
  } else if (g) {
    const w = E.weekCount(ny), d = g - v.sold, extra = Math.ceil(Math.abs(d) / v.avg);
    a.push([`${usd(g / w)} a week`, `${ny} has ${w} Vector weeks. You averaged ${usd(v.sold / v.weeks.length)} a week in ${v.y}.`]);
    a.push([d > 0 ? `${pct(d, v.sold)} more than ${v.y}` : d < 0 ? `${pct(-d, v.sold)} less than ${v.y}` : `The same as ${v.y}`, d > 0 ? `That’s ${usd(d)} more. At your ${usd(v.avg)} average, it takes ${many(extra, 'more order', 'more orders')}, or the same orders at ${usd(g / v.n)} each.` : `You already sold ${usd(v.sold)}.`]);
  }
  return a.length ? `<dl class="facts">${a.map(([x, y]) => `<div><dt>${x}</dt><dd>${y}</dd></div>`).join('')}</dl>` : '<p class="note">Your weekly number will show up here.</p>';
}

// ---------- Drawing the page ----------
function dates() {
  const now = today(), cur = E.yearOf(now), rows = [];
  if (now - E.yearStart(cur) >= 28) rows.push([cur + ' so far', E.yearStart(cur), now]);
  for (let y = cur - 1; y >= Math.max(2021, cur - 8); y--) rows.push([y, E.yearStart(y), E.yearEnd(y)]);
  $('dates').innerHTML = `<thead><tr><th scope="col">Year</th><th scope="col">From</th><th scope="col">To</th></tr></thead><tbody>${rows.map(([y, a, b]) => `<tr><th scope="row">${y}</th>${[a, b].map((d) => `<td><b>${nice(d, 1)}</b><small>${E.iso(d)}</small></td>`).join('')}</tr>`).join('')}</tbody>`;
}

function draw() {
  drawNotes();
  const R = S.orders.length ? E.review(S.orders, focus, today()) : null, out = $('out');
  document.body.classList.toggle('has', !!R); $('start').hidden = !!R; out.hidden = !R;
  $('drop').hidden = !!R;
  $('fine').textContent = R ? 'Sales are CPO from your order export, with cancelled and voided orders left out. Order counts leave out $0 orders. Years and weeks go by order date.' : '';
  if (!R) {
    $('slot').append($('drop'));
    if (S.orders.length) { notes.push(['bad', 'These files only have $0 or cancelled orders, so there is nothing to review yet.']); drawNotes(); }
    $('slot').append($('exbtn') || Object.assign(document.createElement('button'), { id: 'exbtn', type: 'button', className: 'plain', textContent: 'See an example first' }));
    out.innerHTML = ''; document.title = 'CUTCO Year Review'; return;
  }
  const v = R.now, dead = v.dead, ck = checks(R);
  document.title = `${S.name ? S.name + ', ' : ''}${v.y} CUTCO Year Review`;
  out.innerHTML = `<div class="bar0 screen"><div class="wrap">
    <div class="tabs" role="group" aria-label="Year to review">${R.years.map((y) => `<button type="button" data-year="${y.y}" aria-pressed="${y === v}">${y.y}</button>`).join('')}</div>
    <div class="acts">${example ? '<button type="button" data-do="start">Use my own orders</button>' : '<button type="button" data-do="add">Add more files</button>'}<button type="button" data-do="print">Print or save as PDF</button></div></div></div>
  ${headline(R)}
  ${ck.length ? `<div class="wrap screen"><details class="ck" open><summary>${many(ck.length, 'thing')} to know about your files</summary><ul>${ck.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details></div>` : ''}
  <section><div class="wrap two">${sources(R)}</div></section>
  ${campaigns(R)}${weeks(R)}${shows(R)}${byYear(R)}${sizeTop(R)}${goal(R)}
  ${example ? '' : `<section class="keep screen"><div class="wrap"><h2>${savedOk ? 'Your data stays with you' : 'Your browser wouldn’t save this'}</h2><p class="sub">${savedOk ? 'It’s saved only in this browser, and no one else gets it. Come back to this page on this device and your review will be here. Some browsers, like Safari, clear saved pages you haven’t opened for a week, so keep a copy too. To use another phone or computer, drop your copy in there.' : 'It will be gone when you close the page. Save a copy, then drop it back in next time.'}</p><div class="acts"><button type="button" data-do="copy">Save a copy</button><button type="button" data-do="erase" class="plain">Erase my data</button></div></div></section>`}`;
  $('fine').textContent += dead.n ? ` The ones left out of ${v.y} add up to ${usd(dead.sold)}.` : '';
}

// ---------- Clicks and typing ----------
let armed = 0;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'exbtn') { example = true; S = { orders: window.exampleOrders(E, E.yearOf(today()) - 1), goals: {}, name: '' }; focus = undefined; notes = []; draw(); scrollTo({ top: 0 }); return; }
  if (b.dataset.year) { focus = +b.dataset.year; draw(); document.querySelector(`[data-year="${focus}"]`).focus({ preventScroll: true }); return; }
  const a = b.dataset.do;
  if (a === 'print') print();
  if (a === 'add') $('file').click();
  if (a === 'start') { example = false; S = { orders: [], goals: {}, name: '' }; notes = []; draw(); scrollTo({ top: 0 }); }
  if (a === 'copy') {
    const url = URL.createObjectURL(new Blob([JSON.stringify(pack())], { type: 'application/json' })), l = Object.assign(document.createElement('a'), { href: url, download: `cutco-year-review-${E.iso(today())}.json` });
    document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  if (a === 'erase') {
    if (Date.now() - armed > 6000) { armed = Date.now(); b.textContent = 'Tap again to erase everything'; setTimeout(() => { if (b.isConnected) b.textContent = 'Erase my data'; }, 6000); return; }
    armed = 0; let gone = true; try { localStorage.removeItem(KEY); localStorage.removeItem('cutco-year-review-joined'); } catch (x) { gone = false; }
    S = { orders: [], goals: {}, name: '' }; focus = undefined; notes = [gone ? ['ok', 'Erased. Nothing is saved in this browser now.'] : ['bad', 'Your browser blocked the erase. Clear this site’s data in your browser settings.']]; draw(); scrollTo({ top: 0 });
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'name') { S.name = t.value.trim(); save(); }
  if (t.dataset.goal) {
    const n = Math.min(+t.value.replace(/\.\d*$/, '').replace(/\D/g, ''), 1e9); if (n) S.goals[t.dataset.goal] = n; else delete S.goals[t.dataset.goal];
    save(); $('plan').innerHTML = plan(E.review(S.orders, focus, today()));
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'file') { const f = [...t.files]; t.value = ''; take(f); }
  if (t.dataset.goal) { const n = S.goals[t.dataset.goal], R = E.review(S.orders, focus, today()); t.value = n ? num(n) : ''; const h = document.createElement('div'); h.innerHTML = headline(R); document.querySelector('#out h1').textContent = h.querySelector('h1').textContent; }
});
// The sign-up box is a sealed frame. All it can tell this page is how tall it is and that someone joined.
const JOINED = 'cutco-year-review-joined', frame = document.querySelector('#join iframe');
try { if (localStorage.getItem(JOINED)) { $('join').hidden = true; document.querySelector('.more').hidden = true; } } catch (e) { /* show it */ }
addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow || !e.data || e.data.from !== 'cyr-join') return;
  if (e.data.height > 0 && e.data.height < 3000) frame.height = e.data.height;
  if (e.data.joined === true) try { localStorage.setItem(JOINED, '1'); } catch (x) { /* it will just ask again */ }
});
let depth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; document.body.classList.add('over'); } });
addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('over'); } });
addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('over'); take(e.dataTransfer.files); });
const tipOff = () => { const t = $('tip'); if (t) t.hidden = true; document.querySelectorAll('#weeks i.on').forEach((i) => i.classList.remove('on')); };
document.addEventListener('pointermove', (e) => {
  const box = e.target.closest?.('#weeks'); if (!box) { tipOff(); return; }
  const r = box.getBoundingClientRect(), all = box.querySelectorAll('i'), i = all[Math.min(all.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * all.length)))], t = $('tip');
  tipOff(); i.classList.add('on'); t.textContent = i.dataset.t; t.hidden = false; const m = i.getBoundingClientRect(); t.style.left = Math.max(0, Math.min(r.width - t.offsetWidth, m.left - r.left + m.width / 2 - t.offsetWidth / 2)) + 'px';
});

load(); dates(); draw();
})();
