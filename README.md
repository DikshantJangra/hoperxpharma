<div align="center">

<img src="docs/assets/banner.svg" alt="HopeRxPharma: the operating system for modern pharmacies" width="100%">

<br>

![Status](https://img.shields.io/badge/status-production_ready-10b981?style=flat-square)
[![Stars](https://img.shields.io/github/stars/DikshantJangra/hoperxpharma?style=flat-square&color=10b981)](https://github.com/DikshantJangra/hoperxpharma/stargazers)
[![Forks](https://img.shields.io/github/forks/DikshantJangra/hoperxpharma?style=flat-square&color=10b981)](https://github.com/DikshantJangra/hoperxpharma/forks)
[![Issues](https://img.shields.io/github/issues/DikshantJangra/hoperxpharma?style=flat-square&color=10b981)](https://github.com/DikshantJangra/hoperxpharma/issues)
[![Last commit](https://img.shields.io/github/last-commit/DikshantJangra/hoperxpharma?style=flat-square&color=10b981)](https://github.com/DikshantJangra/hoperxpharma/commits/main)
![Repo size](https://img.shields.io/github/repo-size/DikshantJangra/hoperxpharma?style=flat-square&color=10b981)
![Top language](https://img.shields.io/github/languages/top/DikshantJangra/hoperxpharma?style=flat-square&color=10b981)
![License](https://img.shields.io/badge/license-all_rights_reserved-6b7280?style=flat-square)

**Billing, batch-level inventory, procurement, prescriptions, GST and patient messaging in one platform, built for Indian retail pharmacy.**

<br>

[![Live App](https://img.shields.io/badge/Live_App-hoperxpharma.vercel.app-10b981?style=for-the-badge&logo=vercel&logoColor=white)](https://hoperxpharma.vercel.app)
[![API Health](https://img.shields.io/badge/API-Health_Check-047857?style=for-the-badge&logo=render&logoColor=white)](https://hoperxpharma.onrender.com/api/v1/health)

![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-404d59?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2d3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169e1?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06b6d4?logo=tailwindcss&logoColor=white)
![Typesense](https://img.shields.io/badge/Typesense-27-d91e63)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2ead33?logo=playwright&logoColor=white)

[Features](#features) &nbsp;|&nbsp; [Screenshots](#screenshots) &nbsp;|&nbsp; [Architecture](#architecture) &nbsp;|&nbsp; [Engineering](#engineering) &nbsp;|&nbsp; [Quick Start](#quick-start) &nbsp;|&nbsp; [Docs](docs/README.md)

<br>

<img src="public/screenshots/dashboard.png" alt="Dashboard with revenue, prescription queue, stock and expiry alerts" width="92%">

</div>

> [!NOTE]
> **Production ready.** Want it for your pharmacy, or want to work with the developer? [contact@dikshantjangra.me](mailto:contact@dikshantjangra.me)

---

## Why HopeRxPharma

A pharmacy is not a generic shop. Stock expires by batch, one strip is sold as single tablets, every invoice has tax rules, and patient data is sensitive. HopeRxPharma models those rules in the data layer instead of bolting them onto a general retail tool.

<div align="center">

| **158** | **500+** | **180** | **500+** | **48** |
|:---:|:---:|:---:|:---:|:---:|
| database models | API route handlers | app pages | React components | test files |

</div>

## Features

<table>
<tr>
<td width="50%" valign="top">

### Point of Sale
- Barcode scanning with the device camera
- Keyboard-first billing flow
- Split payments: cash, card, UPI, wallet
- Sale drafts, refunds and credit notes
- PDF invoices with UPI QR codes

</td>
<td width="50%" valign="top">

### Inventory
- Batch and expiry tracking
- FEFO recommendations with deviation tracking
- Unit conversion for partial packs
- Low stock and expiry alerts
- Stock movements and adjustments

</td>
</tr>
<tr>
<td valign="top">

### Procurement
- Purchase orders with templates and attachments
- Goods receipt with discrepancy tracking
- Supplier invoices and consolidated invoices
- Supplier returns, payments and licences

</td>
<td valign="top">

### Prescriptions and Patients
- Prescription upload with in-browser OCR
- Versioned prescriptions and dispense workflow
- Patient profiles, consents and refills
- Prescriber directory

</td>
</tr>
<tr>
<td valign="top">

### GST and Reporting
- HSN codes, tax slabs and GSTIN validation
- GST ledger, returns and reconciliation
- Sales, purchase, inventory and profit reports
- Margin ledger

</td>
<td valign="top">

### Engagement
- WhatsApp Business (Cloud API) inbox and templates
- Email through per-store Gmail OAuth
- Loyalty programme
- Customer portal

</td>
</tr>
<tr>
<td valign="top">

### Medicine Intelligence
- Master medicine catalogue with store overlays
- Salt composition mapping and substitutes
- Typo-tolerant search
- Gemini-powered assistance

</td>
<td valign="top">

### Administration
- Role-based access control and admin PIN
- Email and password, magic link and Google sign-in
- Activity, access and audit logs
- Razorpay subscriptions

</td>
</tr>
</table>

### On the roadmap

Some screens exist in the UI but are not yet backed by a complete API: insurance and supplier claims, demand forecasting and insights, multi-store transfers, campaigns and coupons, and the regulatory dashboards.

## Screenshots

<sub>Shown with sample data.</sub>

<table>
<tr>
<td width="50%" align="center"><img src="public/screenshots/pos.png" alt="Point of sale"><br><b>Point of Sale</b></td>
<td width="50%" align="center"><img src="public/screenshots/inventory.png" alt="Inventory"><br><b>Inventory</b></td>
</tr>
<tr>
<td align="center"><img src="public/screenshots/prescriptions.png" alt="Prescription verification"><br><b>Prescriptions</b></td>
<td align="center"><img src="public/screenshots/suppliers.png" alt="Supplier overview"><br><b>Suppliers</b></td>
</tr>
<tr>
<td colspan="2" align="center"><img src="public/screenshots/whatsapp.png" alt="WhatsApp inbox" width="50%"><br><b>WhatsApp Inbox</b></td>
</tr>
</table>

## Architecture

<img src="docs/assets/architecture.svg" alt="Architecture: Next.js web app, Express API, services, repositories, PostgreSQL, Typesense, jobs and integrations" width="100%">

A sale, end to end:

<img src="docs/assets/sale-flow.svg" alt="Sale flow: scan barcode, FEFO batch recommendation, payment, database transaction, invoice" width="100%">

## Engineering

| Area | What is in the code |
|---|---|
| **Layering** | Routes, controllers, services and repositories, with a domain layer for sales, inventory and prescriptions |
| **Data integrity** | Prisma transactions for multi-step writes, idempotency handling in payment and goods-receipt paths |
| **Security** | Helmet with CSP and HSTS, strict origin allow-list, global and per-user rate limits, request inspection for SQL injection |
| **Secrets** | AES-256-GCM authenticated encryption for stored credentials |
| **Sessions** | JWT access and refresh tokens, session timeout |
| **Webhooks** | Signature verification for Meta WhatsApp events |
| **Observability** | Winston logging with rotation, correlation IDs, health endpoint |
| **Background work** | Scheduled expiry, low-stock and payment reconciliation jobs, retry workers |
| **Testing** | Jest unit, integration and property-based tests (fast-check), Playwright end-to-end flows |
| **Delivery** | Web on Vercel, API on Render, Dockerfile bundling the API with Typesense |

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 15, React 18, TypeScript, Tailwind CSS, Zustand, TanStack Query, React Hook Form, Zod |
| **Backend** | Node.js, Express 5, Joi, express-validator, Passport, node-cron |
| **Data** | PostgreSQL, Prisma 6, Typesense, Cloudflare R2 |
| **Integrations** | Razorpay, WhatsApp Cloud API, Gmail API, Google Gemini |

## Quick Start

**You need** Node.js 20 or newer, PostgreSQL, and Google OAuth credentials. Typesense is optional.

```bash
git clone https://github.com/DikshantJangra/hoperxpharma.git
cd hoperxpharma

npm install
cd backend && npm install
```

Create `backend/.env`:

```bash
PORT=8000
DATABASE_URL="postgresql://user:password@localhost:5432/hoperx"
DIRECT_URL="postgresql://user:password@localhost:5432/hoperx"
JWT_SECRET="at-least-32-random-characters-here"
JWT_REFRESH_SECRET="another-32-random-characters-here"
GOOGLE_CLIENT_ID="your-client-id"
GOOGLE_CLIENT_SECRET="your-client-secret"
FRONTEND_URL="http://localhost:3000"
```

Create `.env.local` in the project root:

```bash
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Set up the database and start both apps:

```bash
# in backend/
npx prisma db push      # local development database only
npm run seed
npm run dev             # API on http://localhost:8000

# in a second terminal, from the project root
npm run dev             # web on http://localhost:3000
```

The backend build only generates the Prisma client and does not connect to or change a database. Apply committed production schema changes with `cd backend && npm run migrate`; keep `prisma db push` for local development.

<details>
<summary><b>Optional integrations</b></summary>

<br>

| Feature | Variables |
|---|---|
| Search | `TYPESENSE_HOST`, `TYPESENSE_PORT`, `TYPESENSE_PROTOCOL`, `TYPESENSE_API_KEY` |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| File storage | `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` |
| WhatsApp | `WHATSAPP_ENCRYPTION_KEY`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `FB_APP_SECRET` |
| Email | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REDIRECT_URI`, `SMTP_ENCRYPTION_KEY` |
| AI | `GEMINI_API_KEY` |

</details>

<details>
<summary><b>Commands</b></summary>

<br>

| Where | Command | Purpose |
|---|---|---|
| root | `npm run dev` | Start the web app |
| root | `npm run build` | Production build |
| root | `npm run lint` | ESLint |
| root | `npx playwright test` | End-to-end tests |
| backend | `npm run dev` | Start the API with reload |
| backend | `npm test` | Jest tests |
| backend | `npm run test:coverage` | Coverage report |
| backend | `npm run migrate` | Deploy migrations |

</details>

## Project Structure

```text
hoperxpharma/
├── app/                    Next.js routes, layouts, and API routes
├── backend/                Express API, Prisma, tests, and manual diagnostics
├── components/             UI grouped by product area
├── contexts/               Client context providers
├── data/                   Checked-in application data
├── docs/                   Guides, architecture, exports, and archived notes
├── hooks/                  Reusable React hooks
├── lib/                    API clients, stores, services, types, and utilities
├── pages/                  Pages Router compatibility entry points
├── playwright/             Browser tests, fixtures, and run artifacts
├── public/                 Static assets
├── scripts/                Project and data utilities
├── src/                    Legacy JavaScript components and services
├── tests/                  Frontend E2E and load checks
├── types/                  Shared TypeScript declarations
└── utils/                  Shared utility modules
```

Root-level framework configuration stays beside the Next.js entry points. Historical implementation notes are in `docs/archive/implementation-notes/`; one-off source repair scripts are in `scripts/maintenance/legacy-fixes/`. See [the docs index](docs/README.md) for maintained guidance.

## Contributing

1. Fork and create a branch: `git checkout -b feature/your-feature`
2. Follow the conventions in [AGENTS.md](AGENTS.md)
3. Run the tests
4. Open a pull request

## License

All rights reserved. For licensing, [get in touch](mailto:contact@dikshantjangra.me).

---

<div align="center">

<img src="docs/assets/logo.svg" alt="" width="56">

**HopeRxPharma**<br>
<sub>Designed and built by <a href="https://github.com/DikshantJangra">Dikshant Jangra</a> &nbsp;|&nbsp; <a href="mailto:contact@dikshantjangra.me">contact@dikshantjangra.me</a></sub>

[Back to top](#why-hoperxpharma)

</div>
