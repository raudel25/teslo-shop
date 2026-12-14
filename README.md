# Teslo Shop

[![CI](https://github.com/raudel25/teslo-shop/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/raudel25/teslo-shop/actions/workflows/ci.yml)

A full-stack clothing store built with the Next.js App Router: catalog with search, cart and checkout, PayPal payments and an admin panel for products, categories, orders and users.

**Live demo:** https://teslo-shop-phi.vercel.app

![Home](docs/screenshots/home.png)

| Product | Search |
| --- | --- |
| ![Product page](docs/screenshots/product.png) | ![Search results](docs/screenshots/search.png) |

## Features

**Store**
- Catalog by category with pagination and server-side rendering
- Stock per size: sold out sizes are disabled and low stock is flagged
- Search that tolerates typos in any word of the title (Postgres `pg_trgm`), with filters by category, size in stock, price range and availability, and sorting by price
- Cart persisted in the browser, saved delivery addresses
- Checkout with PayPal, with the items reserved for 15 minutes while the customer pays
- Order history with the status and timeline of every order
- English and Spanish, and light and dark themes

**Admin**
- Create and edit products and categories, with stock per size and image uploads to Cloudinary
- Dashboard: revenue by day, KPIs against the previous period, order funnel, best sellers and low stock
- Orders from every user: ship, deliver, cancel or refund them
- User role management

## Tech stack

| | |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions) |
| Language | TypeScript (strict) |
| Database | PostgreSQL + Prisma |
| Auth | Auth.js v5 beta (credentials, JWT sessions) |
| Payments | PayPal Orders API |
| Images | Cloudinary |
| Validation | Zod |
| Client state | Zustand |
| Styles | Tailwind CSS |
| Testing | Vitest against a real Postgres database |
| CI / Deploy | GitHub Actions, Vercel |

## Architecture

```mermaid
flowchart LR
    Browser -->|RSC / Server Actions| Next[Next.js App Router]
    Next --> Guard[Auth guard<br/>session + DB role]
    Guard --> Actions[Server Actions<br/>Zod validation]
    Actions --> Prisma --> DB[(PostgreSQL)]
    Actions --> PayPal[PayPal API]
    Actions --> Cloudinary
    Browser -->|PayPal buttons| PayPal
```

There is no separate API: pages are Server Components that read data through server actions, and client components call the same actions for mutations. Since every server action is a public HTTP endpoint, each one authenticates and authorizes on its own instead of trusting the page that renders it.

```
src/
├── actions/       # Server actions, grouped by domain (order, payments, product…)
├── app/           # Routes: (shop) store and admin, auth pages
├── components/    # Shared UI
├── lib/           # Prisma client, auth guard, errors, mappers
├── store/         # Zustand stores (cart, address, UI)
└── utils/         # Pure helpers: order totals, slugs, formatting
tests/             # Integration tests (Vitest + Postgres)
prisma/            # Schema and migrations
```

## Engineering decisions

### Authorization lives in every server action
Server actions can be called directly with any arguments, so hiding a button or protecting a route in the proxy (middleware) is not enough. Every action gets the user from the session (`getSessionUser` / `getAdminUser` in [`src/lib/auth-guard.ts`](src/lib/auth-guard.ts)) and never accepts a user id from the client. Admin checks read the role from the database, so a demoted admin loses access immediately instead of when their JWT expires. Orders that belong to other users return the same "not found" as missing ones, so ids can't be probed.

### The server decides what is charged, and when
The PayPal order is created on the server with the total computed from the prices stored in the order, so the client can't change the amount. The payment is also captured on the server: the browser only reports that the buyer approved it. A capture pays an order only if it is completed and matches the order's invoice id, currency and exact amount, and the order is found by the PayPal id stored when it was created, never by what PayPal reports.

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant P as PayPal
    B->>S: createPayPalOrder(orderId)
    S->>S: owner check, reservation valid, total from DB
    S->>P: create order (amount, invoice_id)
    S-->>B: PayPal order id
    B->>P: buyer approves
    B->>S: capturePayPalOrder(paypalOrderId)
    S->>S: extend the reservation (fails if it expired: nothing is charged)
    S->>P: capture
    S->>S: same invoice, currency and amount? mark as paid
    P-->>S: webhook PAYMENT.CAPTURE.COMPLETED (signed)
    S->>S: already paid: nothing to do
```

The webhook covers the cases where the confirmation never reaches the store (the server fails after capturing, the buyer closes the tab): it verifies the signature with PayPal, ignores retries of events it already handled, and marks the order as paid. If the order was cancelled in the meantime, the payment is refunded. Refunds, from the admin or from the PayPal dashboard, go through PayPal first and only then mark the order as refunded and restock it.

### Orders have a lifecycle, and unpaid orders don't hold stock forever
Orders move through `pending → paid → shipped → delivered`, `pending → cancelled` and `paid → refunded`, and every change is recorded in a timeline. A change is a conditional update from the statuses that allow it, so two concurrent changes (a payment and an expiration, two cancellations) can't both apply.

Placing an order takes its units from stock, so an unpaid order reserves them for 15 minutes. After that it is cancelled and restocked: before taking a new order, when the order is viewed, and from a cron route. Capturing a payment first extends the reservation with a conditional update, and expiring an order checks the reservation again in the update itself, so an order can't expire while its payment is being captured.

### Stock is tracked per size and can't be oversold
Each size of a product is a variant with its own stock (`ProductVariant`), so a shirt can be sold out in M and still available in L. Order creation runs in a single transaction and decrements each variant with a conditional update (`WHERE stock >= quantity`): when two customers buy the last unit at the same time, only one of them succeeds. A `CHECK (stock >= 0)` constraint in the database backs this up, and prices always come from the database.

Introducing variants needed a data migration: the old per-product stock was split evenly across its sizes before dropping the old columns.

### Money is exact
Prices and tax rates are stored as `DECIMAL`, and totals are computed in integer cents by a single function ([`src/utils/orderTotal.ts`](src/utils/orderTotal.ts)) used both for what the customer sees and for what PayPal charges. Each order stores the tax rate it was created with.

### Search filters live in the URL
The filters are a plain GET form, so they work without JavaScript and a filtered search can be shared. The URL parameters are parsed with Zod, and a value that doesn't parse is ignored instead of failing the page. The query is built from parameterized `Prisma.sql` fragments, the sort from a closed list, and a GIN trigram index serves both the typo-tolerant matching (`word_similarity`) and the `ILIKE '%term%'` matches.

### Metrics agree with what was charged
The dashboard computes order totals in SQL with the same rounding as the checkout, groups sales by day in the store's time zone (a sale at 11 pm in Mexico City counts for that day, not the next UTC day), and leaves refunded orders out of revenue. Abandonment is measured only over orders that were decided, since a pending one may still be paid. Tests pin each of these definitions.

### Errors don't leak internals
Only errors meant for the user (`UserFacingError`) reach the client. Anything else, such as a Prisma error, is logged and replaced by a generic message.

### External side effects are cleaned up
Images are uploaded to Cloudinary before the product is saved, since a database transaction can't include network calls. If saving fails, or one of several uploads fails, the uploaded images are deleted, and deleting an image also removes it from Cloudinary.

## Testing

Integration tests run the real server actions against a real Postgres database (`<db>_test`, created and migrated automatically). Only the session, PayPal and Cloudinary are mocked.

They cover:
- **Authorization:** role changes, admin-only actions, order and address ownership, no password hashes in responses
- **Payments:** amount, currency and invoice mismatches, incomplete captures, idempotency, PayPal errors, no charge after a reservation expires
- **Order lifecycle:** allowed and forbidden transitions, cancellations and refunds that restock exactly once, reservations that expire (also while a capture is in progress)
- **Webhook:** signature verification, retries handled once, late payments refunded, refunds made in PayPal
- **Orders:** database prices, validation, rollback, independent stock per size, 10 concurrent orders for the last 3 units of a size
- **Catalog:** variants validation and updates, image validation and Cloudinary cleanup, slug normalization
- **Search:** relevance, typos, every filter and their combination, invalid URL parameters, SQL in the query

```bash
yarn test
```

GitHub Actions runs typecheck, lint, tests and a production build on every push and pull request.

## Getting started

Requirements: Node.js 22, Yarn and Docker.

```bash
# 1. Install dependencies
yarn install

# 2. Start Postgres (use DB_PORT=5433 docker compose up -d if 5432 is taken)
docker compose up -d

# 3. Configure environment variables
cp .env.example .env
# set AUTH_SECRET (openssl rand -base64 32); Cloudinary and PayPal sandbox
# credentials are only needed for image uploads and payments

# 4. Create the schema and load sample data
yarn prisma migrate deploy
yarn seed

# 5. Run
yarn dev
```

Open http://localhost:3000 and log in with one of the seeded users:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@teslo.com | 123456 |
| User | user@teslo.com | 123456 |

### Scripts

| Command | |
| --- | --- |
| `yarn dev` | Development server |
| `yarn test` | Integration tests |
| `yarn typecheck` | TypeScript check |
| `yarn lint` | ESLint |
| `yarn build` | Apply migrations and build for production |
| `yarn seed` | Reset the database with sample data |

## Roadmap

- End-to-end tests of the checkout with Playwright
- Rate limiting on login and registration, and email verification
- Move to the stable Auth.js v5 release when it is published

## Origin

The project started from the Teslo Shop project of Fernando Herrera's Next.js course. On top of it I added the authorization model, stock per size, the order lifecycle with stock reservations, server-side payment capture and verification, the PayPal webhook and refunds, exact money handling, the test suite and CI, along with a number of bug fixes.
