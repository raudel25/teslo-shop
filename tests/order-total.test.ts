import { describe, expect, it } from "vitest";
import { getOrderTotals } from "@/utils";

describe("getOrderTotals", () => {
  it("adds cents exactly where floating point would drift", () => {
    // 19.99 * 3 is 59.970000000000006 in floating point
    expect(getOrderTotals([{ price: 19.99, quantity: 3 }], 0)).toEqual({
      subtotalCents: 5997,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it("rounds the tax once, on the subtotal", () => {
    // 15% of 0.10 + 0.20 = 0.045 -> 0.05
    const lines = [
      { price: 0.1, quantity: 1 },
      { price: 0.2, quantity: 1 },
    ];

    expect(getOrderTotals(lines, 15)).toEqual({
      subtotalCents: 30,
      taxCents: 5,
      totalCents: 35,
    });
  });
});
