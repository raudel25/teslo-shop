# teslo-shop

A clothing store built with the Next.js App Router (Server Components and
Server Actions), Prisma and PostgreSQL, with PayPal payments, Cloudinary
images and Auth.js credentials. Deployed on Vercel. `README.md` explains the
architecture and the main decisions for readers of the repository.

## Commands

```sh
docker compose up -d             # Postgres for development (DB_PORT=5433 if 5432 is taken)
cp .env.example .env             # then set AUTH_SECRET (openssl rand -base64 32)
yarn prisma migrate deploy       # apply the migrations
yarn seed                        # reset the database with sample data
yarn dev                         # development server
yarn test                        # integration tests (Vitest + Postgres)
yarn typecheck                   # tsc --noEmit
yarn lint                        # eslint (flat config: eslint.config.mjs)
yarn build                       # apply migrations and build for production
scripts/release.sh <major|minor|patch|X.Y.Z> [--dry-run]   # see Releases
```

Seeded users: `admin@teslo.com` and `user@teslo.com`, password `123456`.

## Layout

```
src/
  actions/        server actions by domain: order, payments, product, category, users, address, auth
  app/            routes: (shop) store and admin, auth pages
  components/     shared UI
  conf/           constants shared by server and client (TAX_PERCENT, SIZES, fonts)
  interfaces/     types used by the UI and the actions
  lib/            server modules: prisma client, auth-guard, errors, product-mapper,
                  order-status, reservations, payments, paypal (HTTP client),
                  paypal-webhooks, search (URL filters schema)
  store/          Zustand stores persisted in the browser (cart, address)
  utils/          pure helpers (orderTotal, slug, formatting)
  seed/           sample data and the seed script
prisma/           schema.prisma and migrations
tests/            integration tests; helpers.ts has the factories and loginAs
docs/screenshots/ images used by the README
```

## Rules of the server actions

Every server action is a public HTTP endpoint that can be called with any
arguments, whatever page renders it.

- Authenticate and authorize inside the action, with `getSessionUser()` or
  `getAdminUser()` from `src/lib/auth-guard.ts`. Never take a user id from
  the client; take it from the session. `getAdminUser` reads the role from
  the database on purpose (the JWT can be stale).
- Resources of other users return the same "not found" as missing ones.
- Validate input with Zod. Zod objects drop unknown fields, which is what
  keeps client-sent extras (a price, `rememberAddress`) out of the database.
- Throw `UserFacingError` (`src/lib/errors.ts`) for messages the user may
  see, and return `toErrorMessage(error)` from the catch: anything else is
  logged and replaced by a generic message.
- Decimals can't be passed to client components: convert them at the
  boundary (`toProduct` in `src/lib/product-mapper.ts`, `.toNumber()`), and
  fetch products with `productInclude` so every product has the same shape.
- Call `revalidatePath` after a mutation, with the real route
  (`/product/<slug>`, not `/products/...`), outside the `try` that undoes
  side effects.

## Money, stock and payments

- Prices and tax rates are `DECIMAL`. Totals are computed in integer cents by
  `getOrderTotals` (`src/utils/orderTotal.ts`), used both by the summary
  shown and by the amount sent to PayPal: never compute a total elsewhere.
  Each order stores its tax rate; new orders use `TAX_PERCENT`.
- Stock is per size (`ProductVariant`, unique per product and size). A
  product is offered in the sizes it has a variant for. Stock is only
  decremented inside the order transaction, with a conditional update
  (`stock >= quantity`); the database also has `CHECK (stock >= 0)`.
- The PayPal order is created on the server (`createPayPalOrder`) with the
  total from the database. A capture pays an order only if it is completed
  and has the same invoice id, currency and amount (`captureMatchesOrder` in
  `src/lib/payments.ts`), and the order is found by the stored
  `transactionId`, never by the invoice id PayPal reports. The PayPal HTTP
  client is `src/lib/paypal.ts`; tests fake it with `tests/paypal-mock.ts`.
- Orders move through `pending -> paid -> shipped -> delivered`,
  `pending -> cancelled` and `paid -> refunded` only through `transitionOrder`
  (`src/lib/order-status.ts`): a conditional update that also records the
  event of the timeline. Cancelling restocks in the same transaction.
- An unpaid order holds its stock until `reservedUntil`
  (`RESERVATION_MINUTES`); `expireReservations` (`src/lib/reservations.ts`)
  cancels and restocks it after that. It runs before placing an order, when
  an order is viewed and from the cron route. The payment is captured on the
  server (`capturePayPalOrder`), which first extends the reservation with a
  conditional update so it can't expire mid-capture, and doesn't charge if it
  already expired.
- The PayPal webhook (`src/app/api/webhooks/paypal/route.ts`) verifies the
  signature with PayPal, records handled event ids in `WebhookEvent` (and
  forgets an event whose handling throws, so PayPal's retry handles it), and
  dispatches to `src/lib/paypal-webhooks.ts`. Handlers must be idempotent.
  Refunds call PayPal first and only then change the order (`refundOrder`).
- Cloudinary uploads happen before the transaction (it can't include network
  calls): if saving fails, the uploaded images are deleted.

## Dashboard

- `src/lib/dashboard.ts` computes the metrics in SQL. Revenue is the total of
  orders paid and not refunded (`PAID`), with the same rounding as
  `getOrderTotals`, by day in `TIME_ZONE`; use the shared `ORDER_TOTALS` and
  `PAID` fragments instead of repeating them. Abandonment counts only decided
  orders. Charts follow the dataviz rules: one hue (`accent`) for a single
  series, tooltip on hover and focus, and a table with the same data.

## Database and migrations

- `prisma migrate dev` refuses to run in a non-interactive shell. Generate
  the SQL with `yarn prisma migrate diff --from-url "$DATABASE_URL"
  --to-schema-datamodel prisma/schema.prisma --script` against a database
  that has every migration applied, and save it as
  `prisma/migrations/<timestamp>_<name>/migration.sql`.
- Read the generated SQL before saving it: Prisma drops columns before
  creating their replacement, so data migrations must be written by hand
  (create, copy the data, then drop; see `*_product_variants`). Things
  Prisma can't express (CHECK constraints, extensions like `fuzzystrmatch`)
  go in the migration SQL with a comment.
- Back up the development database before applying a migration that moves
  data (`docker exec <container> pg_dump -U teslo_shop -d teslo_shop -Fc -f /tmp/<name>.dump`).
- `yarn build` runs `prisma migrate deploy`: the Vercel build migrates the
  production database.

## Tests

- Tests call the real server actions against a real Postgres database:
  `<database>_test`, derived from `DATABASE_URL` (or `TEST_DATABASE_URL`),
  created and migrated by `tests/global-setup.ts` and truncated before each
  test. Only `auth()` (`loginAs`), `revalidatePath`, PayPal (`fetch`) and
  Cloudinary are mocked.
- Every fix gets a test that fails without it. To check that a test catches
  a bug, reintroduce the bug on purpose and see it fail; if nothing fails,
  either the test is missing or the code was not needed.
- Test files share one database, so they run sequentially
  (`fileParallelism: false`).

## Working locally

- Never run `yarn build` or `next start` in this directory while the user
  runs `yarn dev`: both write `.next` and break each other. Build in a
  `git worktree` instead.
- A worktree with a symlink to this `node_modules` makes the Prisma client
  read this directory's `.env` (its path is relative to the generated
  client), so scripts like the seed hit the development database. Export
  `DATABASE_URL` explicitly before running anything there.
- Headless Chrome ignores narrow window sizes; to see the mobile layout,
  screenshot a page that loads the app in an `<iframe>` of the target width.

## Branches, CI and releases

- `develop` is the working branch. `main` only receives releases, and Vercel
  deploys `main` to production.
- `.github/workflows/ci.yml`: typecheck, lint, tests and build, on every push
  (except `main`) and on every pull request. It is also called by the
  release workflow.
- `.github/workflows/release.yml`: on every push to `main`, if the version in
  `package.json` has no tag yet, it runs CI and publishes the GitHub release
  `vX.Y.Z` with the notes of that version from `CHANGELOG.md`.
- To release, use the `/release` skill (`.claude/skills/release/`) or
  `scripts/release.sh <major|minor|patch|X.Y.Z> [--dry-run]` from a clean
  `develop` in sync with origin. The script bumps the version, dates the
  changelog, runs typecheck, lint and tests, merges `develop` into `main` and
  pushes both. Always confirm with the user before running it without
  `--dry-run`: it deploys to production.
- Keep `## [Unreleased]` in `CHANGELOG.md` up to date as changes land: it
  becomes the release notes.

## Conventions

- Commit messages are short and lowercase, with a type prefix: `feat:`,
  `fix:`, `test:`, `docs:`, `ci:`, `chore:`. One commit per change; the body
  explains why when it isn't obvious.
- Code, comments, UI texts, commits and the changelog are in English.
- Texts are translated with next-intl (`messages/en.json` and `es.json`): no
  literal UI text in components or in the messages returned by actions. Use
  `useTranslations` in components and `getTranslations` in async components
  and actions. Keys are typed from `en.json`, and `tests/i18n.test.ts`
  checks both languages have the same keys and placeholders. The locale comes
  from the `NEXT_LOCALE` cookie or the browser (`src/i18n/request.ts`), not
  from the URL. Prices: `format.number(value, "currency")`; dates:
  `format.dateTime(date, "long")`, in the store time zone (`TIME_ZONE`).
- Data stored for the UI is stored as codes, not as English text (e.g. the
  notes of order events, `EVENT_NOTES`), so it can be translated.
- Colors come from the semantic tokens of `tailwind.config.ts` (`background`,
  `surface`, `muted`, `foreground`, `muted-foreground`, `border`, `accent`,
  `danger`, `success`, `warning`), CSS variables with a light and a dark
  value in `globals.css`. Don't use palette colors like `bg-white` or
  `text-gray-900`: they don't change with the theme. For colored labels use
  a tinted background (`bg-success/15 text-success`), readable in both.
- Comments explain why, not what, and stay short.
- Record user-visible changes in `CHANGELOG.md` (Keep a Changelog groups:
  `Added`, `Changed`, `Fixed`, `Removed`, `Security`), described for users,
  not commit by commit.
- Update `README.md` when a feature or an engineering decision it describes
  changes.
