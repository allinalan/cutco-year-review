# CUTCO Year Review

Public static site on GitHub Pages (`main`, root). No build, no libraries, no server.

- `engine.js`: reading files and all the math. `app.js`: the page. `example.js`: invented orders for the example button.
- Test with `node --test`. Every test order is made up.
- This repo is public. Never commit a real export, a saved copy, or any rep's or customer's numbers or names.
- Keep `connect-src 'none'` in `index.html`. The owner decided (2026-12-30) that data lives only in the visitor's browser: no logins, no database, no uploads. The one exception he asked for the same day is the optional sign-up box.
- Shows and malls are separate everywhere (his word, 2026-12-30). Vector's export has no mall tag, so `isMall` in `engine.js` goes by the event name; swap meets are shows, as Vector files them.
- Change the `?v=` on all four files in `index.html` with every publish, so a returning visitor never gets old and new code mixed.
- Campaigns go by Vector week: 1 is weeks 1 to 17, 2 is weeks 18 to 35, 3 is week 36 to year end. Alan gave April 28, 2026 (2026-12-30), and Vector's Close Out Dates agree for 2026 and 2027. Older 52-week years use the same week numbers. In a 53-week year Campaign 1 takes the extra week: 2025 is April 29 (Alan's word, 2026-12-30) and September 2 (a Vector regional e-mail from August 29, 2025, found by the 2027 Planning session).
- The page only shows the data (his word, 2026-12-30): no tips, no advice, no "things to work on".
- Never list, count or judge the smallest events (his word, 2026-12-30): most are reorders tagged to an old show, not a show that sold badly.
- The biggest shows split into at the booth and outside the booth (Alan asked, 2027-01-01). Vector's Order Flag says which: `Booth Sale`, or `Event Free Look Lead` / `Event Service Call Lead`. Any other flag shows as "not marked". The note saying outside only counts orders tagged to the show stays: a later service call that was never tagged to it sits under Service calls.
- The sign-up box (`join.html`, `join.js`) is a sandboxed frame without `allow-same-origin`, so it cannot read orders. Never add that word, and never send it anything from the main page. It adds a row to `site_leads` (source `cutco-year-review`) in the All In Automation Site database; the existing site-leads job posts it to #aia-leads. It stays optional.
- "This is only as accurate as your tags" is a big, bold panel right under the front page headline, and is repeated small under the sales-by-source bars. Alan asked for it so nobody thinks the tool is broken when their orders were never tagged. The page does not read the Marketing Method column, so don't say it does.
- "Your data stays with you" is a big panel right under the drop box, and is said in the headline text too. Never move it to fine print.
- Never rename the repo or move the page: people have the link, and their saved data belongs to that address.
- Bump the saved format (`SAVE` in `app.js`) only with code that still opens the old one.

## Rules worth knowing
- Vector years start on a Tuesday. The start dates in `engine.js` (2021 to 2026) were checked against real tab weeks; 2027 matches Vector's Close Out Dates. 2028 on uses the pattern: a year ends on the last Monday on or before December 29. Before 2021 is January 1 to December 31.
- Each order goes in one source, in this order: service event name, any other event, `Service Call` flag, BIZ type, RLT type, booth or event flag, reorder flag, `New` flag ("New customers (no event tagged)"), then "Portal and other". Most of the last group has `POR` under R/M, read as the customer portal (not confirmed by Vector). Portal orders Vector flags as reorders stay in Reorders.
- Cancelled and voided orders are left out of every number, because the export leaves CPO on them. The page says how many and how much. A returned order needs nothing: its CPO is already $0 in the export.
- The export's `FSC` order type is not explained anywhere, so the page doesn't label it.
