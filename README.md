# SplitTrail

A working, dependency-free web app for splitting group expenses. Create a trip, add people, record who paid, and choose exactly who shares each expense. Data stays in your browser. No accounts, external APIs, fonts, analytics, package dependencies, or runtime downloads.

## Run

Install **Node.js 22** once, then run from the project directory:

```sh
npm start
```

Open **http://localhost:3000**. There is no `npm install` or build step. You can also run `node server.js`. The server binds to loopback only. To use a different port, run `PORT=3001 npm start`.

## Use

1. Create a trip and choose EUR, USD, or GBP. Each trip uses one currency; no currency conversion occurs.
2. Add each person. Names must be unique within the trip.
3. Enter an expense description, a positive amount, and its payer. Select the people who share it. The payer does not have to participate.
4. Save the expense. Review the exact allocated amounts under “The expense trail.” Open a person’s balance to see every relevant expense: amount paid, their share, and the resulting net amount.
5. Reload or close and reopen the same browser at the same address. Your trips are still there. Use “New trip” to create another and the sidebar to switch between them.

The optional sample uses fictional people and a fictional trip. No sample data is loaded automatically.

## Money and rounding

Amounts are parsed as decimal strings into **integer cents**. `0.29` becomes exactly 29 cents, without multiplying a floating-point decimal. Use a decimal point and at most two decimal places. Zero, negative amounts, exponents, and excess decimal places are rejected.

For `n` selected people, each receives `floor(cents / n)`. The first `cents % n` selected people, in the order they were added to the trip, receive one extra cent. For example, 10.00 shared by three people becomes 3.34, 3.33, 3.33. Selection click order and reloads do not change this allocation. Every cent is assigned; no share differs from another by more than one cent.

**Net balance = total paid − total allocated share.** A positive balance means the person gets money back; a negative balance means they owe. All net balances sum to zero. This version does not record repayments or generate payment instructions.

Limits of 100 trips, 100 people per trip, 1,000 expenses per trip, and 1,000,000,000 cents per expense keep all arithmetic safely within JavaScript’s exact integer range. Browser storage capacity may impose a lower practical limit; failed saves display an error and do not accept the edit.

## Local data and offline use

- Trip data is stored in this browser’s `localStorage` under `splittrail.v1`. The local Node server only serves application files and never receives expense data.
- After the sidebar shows **“Ready for offline use,”** a service worker has cached the app shell. Reloading then works even with the local server stopped. The local server also runs entirely without an internet connection.
- Storage belongs to the exact browser profile and origin. `localhost:3000`, `127.0.0.1:3000`, and other ports have separate storage. Private browsing, clearing site data, or deleting a browser profile may remove trips. This version has no backup/export facility.
- Use one editing tab at a time. Multi-tab coordination, refunds, editing/deleting expenses, settlements, currency conversion, and offline merging are left for later.
- Saved data is validated on load. If it is invalid or inaccessible, edits are disabled and existing data is not overwritten. If needed, use browser developer tools to preserve the `splittrail.v1` value before resetting site data.
- The service worker caches a versioned shell. When changing source files during development, unregister the worker and reload in browser developer tools, or change the `CACHE` version in `public/sw.js` before releasing an updated shell.

## Tests

```sh
npm test
```

Uses Node.js 22’s built-in test runner with no downloaded packages. Tests cover decimal parsing, one-cent remainders, amounts smaller than the group, conservation of cents across many allocations, payer exclusion, stable crew ordering, zero-sum balances, itemized ledgers, save/reopen, invalid saved data, failed storage writes, validation, and serving only public assets.

Verified with Node.js **22.24.0**: all **13 tests passed**. The browser acceptance flow below was performed in Chrome through the actual forms. All four itemized ledgers were inspected. The expected balances survived a page reload, closing and reopening the tab with the Node server stopped, and a server restart. Offline app-shell loading was confirmed with the server unavailable.

To reproduce the browser acceptance check with fictional data:

1. Create “Pine Valley weekend” in EUR. Add Alex, Blair, Casey, and Drew in that order.
2. Add “Lodging” for 240.00, paid by Alex, shared by all four. Each share is 60.00.
3. Add “Taxi” for 30.00, paid by Blair, shared only by Blair and Casey. Each taxi share is 15.00.
4. Confirm total spent is 270.00. Alex gets back 180.00; Blair owes 45.00; Casey owes 75.00; Drew owes 60.00.
5. Open each balance and inspect its expense breakdown. Drew’s breakdown contains only lodging. Blair’s is −60.00 for lodging and +15.00 for the taxi.
6. Reload and verify the same expenses, shares, and balances. Stop and restart the Node server and reload again. Once the offline cache is ready, stop the server and reload to check the cached app.

## Files

- `server.js`: Node.js static server with an explicit public asset allowlist.
- `public/domain.js`: validation, integer-cent allocation, and balance calculations shared with tests.
- `public/storage.js`: versioned, validated local storage.
- `public/app.js`: plain browser JavaScript and safe text-based DOM rendering.
- `public/sw.js`: offline app-shell cache; trip data remains in local storage.
- `public/index.html`, `public/styles.css`, `public/icon.svg`: responsive English interface, local styles, and original vector icon.
- `test/`: dependency-free automated tests.

## Privacy and publication

The repository includes source, documentation, tests, and fictional fixtures only. Credentials and browser expense data do not belong in Git. `.gitignore` excludes environment files, local state, and logs. Commit metadata uses a project pseudonym and a GitHub no-reply address.

## License

SplitTrail is available under the [MIT License](LICENSE).
