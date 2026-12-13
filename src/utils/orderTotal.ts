interface OrderLine {
  price: number;
  quantity: number;
}

// Total in cents, so amounts can be compared exactly.
export const getOrderTotalCents = (lines: OrderLine[], taxPercent: number) => {
  const subtotal = lines.reduce(
    (total, line) => line.price * line.quantity + total,
    0
  );

  return Math.round(subtotal * (1 + taxPercent / 100) * 100);
};

export const centsToAmount = (cents: number) => (cents / 100).toFixed(2);
