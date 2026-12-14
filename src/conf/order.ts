// Tax percentage applied to new orders. Each order stores the rate it was
// created with, so changing it doesn't alter existing orders.
export const TAX_PERCENT = 15;

// How long an unpaid order holds its stock.
export const RESERVATION_MINUTES = 15;

// Extra time a reservation gets while PayPal captures its payment, so it
// can't expire in the middle.
export const CAPTURE_GRACE_MINUTES = 5;
