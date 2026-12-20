# Expensio

A free, open-source, private money tracker. Track income, spending, budgets, clients and projects. It works offline, installs like a real app, and **your data never leaves your device**.

**Live:** https://expensiotech.vercel.app

## Features
- **Home:** kept so far, earned, spent, owed to you, cash in pocket and monthly budgets at a glance.
- **Entries:** search, filters, grouped by day, edit, duplicate, delete with undo, CSV export.
- **Projects:** name, date, fee and payment tracking. A payment can be added to income in one tap.
- **Clients:** who owes you what, with part payments.
- **Insights:** 6-month trend, category donut, online vs cash, spending calendar, biggest spends.
- **Cash:** a simple cash-to-carry tracker.
- **10 currencies:** INR, USD, EUR, GBP, JPY, AUD, CAD, CHF, CNY, AED.
- **App lock:** digits-only PIN (PBKDF2 hashed) with optional fingerprint or face unlock (WebAuthn).
- **Premium onboarding**, dark and light themes, hide-amounts mode, keyboard shortcuts, desktop sidebar and mobile tab bar.
- **Offline PWA:** install from your browser's menu (Add to Home Screen).

## Privacy
There is no server and no account. Everything is stored in your browser's `localStorage` on your device. Anyone opening the site gets their own empty app. Use **Settings > Download backup** to move data between devices; **Import CSV** and **Restore backup** are on the first screen.

## CSV format
`Date,Type,Category,Amount,Paid with,Note,Received`. Types: `Income`, `Expense`, `Cash withdrawal`, and `Client owes` (Category = client name, Amount = total, Received = paid so far).

## Run it yourself
No build step. Serve the folder with any static server:

```
npx serve .
```

Fingerprint and install need HTTPS or `localhost`. Deploy the folder as-is to Vercel, Netlify, GitHub Pages or Cloudflare Pages. When you release a change, bump `CACHE` in `sw.js` and `VERSION` in `js/app.js`.

## License
MIT
