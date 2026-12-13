interface OrderLine {
  price: number;
  quantity: number;
}

const toCents = (amount: number) => Math.round(amount * 100);

// Computed in integer cents so the total shown and the amount charged match.
export const getOrderTotals = (lines: OrderLine[], taxPercent: number) => {
  const subtotalCents = lines.reduce(
    (total, line) => toCents(line.price) * line.quantity + total,
    0
  );
  const taxCents = Math.round((subtotalCents * taxPercent) / 100);

  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
};

export const getOrderTotalCents = (lines: OrderLine[], taxPercent: number) =>
  getOrderTotals(lines, taxPercent).totalCents;

export const centsToAmount = (cents: number) => (cents / 100).toFixed(2);
