// The sign-up box. It runs sealed off from the main page (a sandboxed frame with no storage), so it can send only
// what a visitor types here. It adds a row to All In Automation's lead list; the public key below can add and never read.
(function () {
'use strict';
const URL_ = 'https://usdnuxnlcugwbgudffye.supabase.co/rest/v1/site_leads', KEY = 'sb_publishable_u2KHmDIK863yiY98WI113w_FZuWT4HF';
const form = document.querySelector('form'), btn = form.querySelector('button'), $ = (i) => document.getElementById(i);
const tell = (m) => { if (parent !== window) parent.postMessage({ from: 'cyr-join', ...m }, '*'); };
const size = () => tell({ height: Math.ceil(document.querySelector('main').getBoundingClientRect().height) });
new ResizeObserver(size).observe(document.querySelector('main'));
const thanks = () => { form.hidden = true; $('done').hidden = false; $('done').focus({ preventScroll: true }); size(); tell({ joined: true }); };
const say = (id, msg) => { $('e-' + id).textContent = msg; const i = form.elements[id]; if (i && i.setAttribute) { if (msg) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); } return !msg; };

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = form.elements.name.value.trim(), email = form.elements.email.value.trim(), ai = form.elements.ai.value;
  const a = say('name', name ? '' : 'Add your name.'), b = say('email', /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email) ? '' : 'Check your email address.'), c = say('ai', ai ? '' : 'Pick one.');
  say('form', '');
  if (!(a && b && c)) { (a ? b ? form.querySelector('[name=ai]') : form.elements.email : form.elements.name).focus(); return; }
  if (form.elements.website.value) { thanks(); return; } // a bot filled the hidden field
  btn.disabled = true; btn.textContent = 'Sending…';
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ name, email, source: 'cutco-year-review', answers: { role: 'Year Review user', 'Wants AI tools': ai } }) });
    if (!r.ok) throw new Error('status ' + r.status);
    thanks();
  } catch (err) { console.warn('sign-up failed:', err.message); say('form', 'That didn’t go through, so you’re not on the list yet. Try again in a minute.'); }
  btn.disabled = false; btn.textContent = 'Count me in';
});
})();
