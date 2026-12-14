# Changelog

All notable changes to this project are documented here. The format is based
on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.3.0] - 2026-12-14

### Security

- Upgraded to Next.js 16 and React 19, which fix known vulnerabilities of
  Next.js 14, among them one that let requests skip the route protection.

## [0.2.1] - 2026-12-13

### Fixed

- Payments approved in PayPal are recognized at once: the store rejected
  every capture as not matching its order, so orders were only marked as
  paid when the PayPal webhook arrived.
- After paying, the order page waits up to 5 minutes for the confirmation
  instead of 1, since PayPal can take longer to send it.

## [0.2.0] - 2026-12-13

### Added

- Admin dashboard (`/admin`): revenue, paid orders, average order and
  abandoned orders for the last 7, 30 or 90 days, compared with the previous
  period; revenue by day, the order funnel, best sellers and low stock.
- Dark mode: it follows the system by default, and the button in the header
  switches between light and dark.
- Spanish: the store, the admin and the error messages are available in
  English and Spanish, with prices and dates in the format of each language.
  The browser's language decides until the user picks one in the header.
- Order lifecycle: orders are awaiting payment, paid, shipped, delivered,
  cancelled or refunded, and show the history of their changes. The admin
  marks orders as shipped and delivered, and customers can cancel unpaid
  orders, which returns their units to stock. Existing orders become paid or
  awaiting payment.
- Stock reservations: an unpaid order holds its units for 15 minutes, with a
  countdown on the order page. Then it is cancelled and its units go back to
  stock, so abandoned orders no longer keep products out of stock forever.
  Existing unpaid orders older than that are cancelled the same way. A daily
  cron (`/api/cron/expire-orders`, protected by `CRON_SECRET`) also expires
  them when nobody is buying.
- Search filters: category, size with stock, price range and "in stock
  only", and sorting by price, with the number of results. The filters are
  part of the URL.
- Refunds: the admin refunds paid orders that weren't shipped, which returns
  the payment through PayPal and the units to stock.
- PayPal webhook (`/api/webhooks/paypal`, set `PAYPAL_WEBHOOK_ID`): orders
  are marked as paid even if the confirmation never reached the store, a
  payment that arrives after its order was cancelled is refunded, and
  refunds made in the PayPal dashboard are recorded and restocked.
- Stock per size: each size of a product has its own stock. Sold out sizes
  are disabled on the product page, the remaining units of the selected size
  are shown ("Only 1 left" from 3 or less), products with no stock in any
  size show "Sold out", and the admin edits the stock of every size. The
  migration splits the previous stock of each product evenly across its
  sizes (7 units in 3 sizes become 3, 2 and 2).
- Integration tests of the server actions against a real Postgres database
  (`yarn test`), and CI on GitHub Actions (typecheck, lint, tests and build).
- `docker compose up -d` starts the database for development, and
  `.env.example` lists every variable the app needs.

### Changed

- After paying, the order page waits for the payment to be confirmed instead
  of offering to pay again, and updates as soon as the order is paid, also
  when the confirmation arrives later from PayPal.
- The PayPal payment is captured by the server instead of the browser, so
  an order whose reservation expired is never charged.
- Prices and tax rates are stored as exact decimals, and totals are computed
  in cents, so the total shown is always the amount charged. Each order keeps
  the tax rate it was created with.
- Search matches the term anywhere in the title or slug, and tolerates typos
  in any word of the title: "jaket" finds "Men's Quilted Shirt Jacket".
- Unexpected errors show a generic message instead of the internal error.
- Product images can be JPEG, PNG, WebP or AVIF, up to 5 MB and 10 per upload.
- Products can have zero stock.

### Fixed

- The users and orders pages no longer crash when the session belongs to a
  user that no longer exists: they send you to the login page instead.
- An order can no longer sell more units than are in stock, also when
  several customers buy the last units at the same time.
- Users who registered with uppercase letters in their email can log in.
- Slugs with spaces are normalized (`Black Shirt` becomes `black-shirt`),
  also for categories.
- Failed image uploads no longer break the product form or leave orphan
  images in Cloudinary, and deleting an image also removes it from Cloudinary.
- Editing a product refreshes its page.
- Search results are sorted by relevance, and search works on databases that
  were not seeded.
- Orders with products without images no longer fail to load.
- Prices show two decimals in the cart and in orders (instead of values like
  `$59.970000000000006`).
- The store has side margins on mobile, and the product slideshow no longer
  overflows the screen.
- The "Add to cart" button said "Add to car".
- The arrow of dropdowns no longer sits against their edge.
- The seed script no longer fails or leaves the database half filled.

### Security

- Every server action checks the session: users could promote themselves to
  admin, edit products or read other users' orders and addresses by calling
  the actions directly. Admin checks use the role in the database, so a
  demoted admin loses access at once.
- PayPal orders are created on the server with the total of the order, and a
  payment is only accepted if it is completed and matches the order's
  invoice, currency and exact amount.
- The list of users no longer includes password hashes.
- `.env` is no longer in the repository. The Cloudinary key that was
  committed must be rotated.

## [0.1.0] - 2026-12-10

### Added

- Store with catalog by category, search, cart, checkout with PayPal and
  order history.
- Admin panel for products, categories, orders and users.
