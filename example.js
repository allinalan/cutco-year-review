// Made-up orders for the "See an example" button. Nothing here comes from a real person's sales.
(function (root) {
'use strict';
root.exampleOrders = function (E, lastYear) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];
  const amount = () => { const r = rnd(); return Math.round((r < 0.56 ? 60 + rnd() * 420 : r < 0.75 ? 500 + rnd() * 490 : r < 0.93 ? 1000 + rnd() * 950 : r < 0.98 ? 2000 + rnd() * 950 : 3000 + rnd() * 2400)) * 100; };
  const shows = [['Sample Home & Garden Show', 3, 24], ['Example County Fair', 38, 30], ['Made-Up Spring Festival', 13, 16], ['Pretend Boat Show', 6, 11], ['Imaginary Food & Wine Expo', 19, 14], ['Sample Holiday Market', 47, 21], ['Example Quilt Festival', 9, 8], ['Made-Up Gun Show', 28, 5], ['Pretend Street Fair', 43, 10], ['Example City Mall', 49, 13]];
  const out = []; let n = 0;
  for (let k = 2; k >= 0; k--) {
    const y = lastYear - k, w1 = E.weekOne(y), grow = [1, 0.86, 0.74][k];
    const add = (week, e, f, t, c) => out.push({ n: 'ex' + ++n, d: w1 + week * 7 + Math.floor(rnd() * 7), c: c || amount(), x: rnd() < 0.008 ? 1 : 0, t: t || 'REG', e, f, u: 'u' + Math.floor(rnd() * 900) });
    shows.forEach(([name, w, size], i) => { if (k && (i + k) % 5 === 4) return; for (let j = Math.round(size * grow * (0.8 + rnd() * 0.4)); j > 0; j--) add(w, `${y}${100 + i} - ${name}`, rnd() < 0.72 ? (j === 1 && i % 2 ? 'Event Service Call Lead/New Customer' : j === 2 && i % 3 === 0 ? 'Event Free Look Lead/New Customer' : 'Booth Sale/New Customer') : 'Booth Sale/Customer Reorder'); });
    [[16, 'Sampleville'], [34, 'Exampleton'], [41, 'Pretend Springs']].forEach(([w, town], i) => { for (let j = 8 + Math.floor(rnd() * 6); j > 0; j--) add(w, `${y}${200 + i} - ${town} Service & Sales Event`, 'Booth Sale/Customer Reorder'); });
    for (let j = [38, 57, 40][k]; j > 0; j--) add(rnd() < 0.6 ? 20 + Math.floor(rnd() * 11) : Math.floor(rnd() * 50), '', 'Service Call');
    for (let j = 26; j > 0; j--) add(Math.floor(rnd() * 50), '', 'Re-order');
    for (let j = 6; j > 0; j--) add(Math.floor(rnd() * 50), '', pick(['New', 'Other']));
    add(44, '', 'Re-order', 'BIZ', [1184000, 640000, 512000][k]); add(30, '', 'Other', 'RLT', 96000); add(45, '', 'Service Call', 'BIZ', 214000);
  }
  return out;
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
