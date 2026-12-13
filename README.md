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
- Search by any word in the title, plus typo-tolerant matching of short titles (Postgres `fuzzystrmatch`)
- Cart persisted in the browser, saved delivery addresses
- Checkout with PayPal, order history and order detail

**Admin**
- Create and edit products and categories, with stock per size and image uploads to Cloudinary
- Orders from every user and their payment status
- User role management

## Tech stack

| | |
| --- | --- |
| Framework | Next.js 14 (App Router, Server Components, Server Actions) |
| Language | TypeScript (strict) |
| Database | PostgreSQL + Prisma |
| Auth | Auth.js (credentials, JWT sessions) |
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
Server actions can be called directly with any arguments, so hiding a button or protecting a route in the middleware is not enough. Every action gets the user from the session (`getSessionUser` / `getAdminUser` in [`src/lib/auth-guard.ts`](src/lib/auth-guard.ts)) and never accepts a user id from the client. Admin checks read the role from the database, so a demoted admin loses access immediately instead of when their JWT expires. Orders that belong to other users return the same "not found" as missing ones, so ids can't be probed.

### The server decides what is charged
The PayPal order is created on the server with the total computed from the prices stored in the order, so the client can't change the amount. When the payment is confirmed, the order is looked up by the PayPal id stored at creation, and the capture must be completed and match the order's invoice id, currency and exact amount. Confirming a payment twice is a no-op.

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server action
    participant P as PayPal
    B->>S: createPayPalOrder(orderId)
    S->>S: owner check, total from DB
    S->>P: create order (amount, invoice_id)
    S-->>B: PayPal order id
    B->>P: buyer approves and captures
    B->>S: paypalCheckPayment(paypalOrderId)
    S->>P: get order
    S->>S: completed? same invoice, currency and amount?
    S->>S: mark as paid (only once)
```

### Stock is tracked per size and can't be oversold
Each size of a product is a variant with its own stock (`ProductVariant`), so a shirt can be sold out in M and still available in L. Order creation runs in a single transaction and decrements each variant with a conditional update (`WHERE stock >= quantity`): when two customers buy the last unit at the same time, only one of them succeeds. A `CHECK (stock >= 0)` constraint in the database backs this up, and prices always come from the database.

Introducing variants needed a data migration: the old per-product stock was split evenly across its sizes before dropping the old columns.

### Money is exact
Prices and tax rates are stored as `DECIMAL`, and totals are computed in integer cents by a single function ([`src/utils/orderTotal.ts`](src/utils/orderTotal.ts)) used both for what the customer sees and for what PayPal charges. Each order stores the tax rate it was created with.

### Errors don't leak internals
Only errors meant for the user (`UserFacingError`) reach the client. Anything else, such as a Prisma error, is logged and replaced by a generic message.

### External side effects are cleaned up
Images are uploaded to Cloudinary before the product is saved, since a database transaction can't include network calls. If saving fails, or one of several uploads fails, the uploaded images are deleted, and deleting an image also removes it from Cloudinary.

## Testing

Integration tests run the real server actions against a real Postgres database (`<db>_test`, created and migrated automatically). Only the session, PayPal and Cloudinary are mocked.

They cover:
- **Authorization:** role changes, admin-only actions, order and address ownership, no password hashes in responses
- **Payments:** amount, currency and invoice mismatches, incomplete captures, idempotency, PayPal errors
- **Orders:** database prices, validation, rollback, independent stock per size, 10 concurrent orders for the last 3 units of a size
- **Catalog:** variants validation and updates, image validation and Cloudinary cleanup, slug normalization, search relevance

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

- PayPal webhook, so orders are marked as paid even if the buyer closes the tab before confirmation
- End-to-end tests of the checkout with Playwright
- Rate limiting on login and registration, and email verification
- Full-text search with `pg_trgm` for better typo tolerance on long titles
- Upgrade to Next.js 15 and a stable Auth.js release

## Origin

The project started from the Teslo Shop project of Fernando Herrera's Next.js course. On top of it I added the authorization model, server-side payment verification, transactional stock handling, exact money handling, the test suite and CI, along with a number of bug fixes.
