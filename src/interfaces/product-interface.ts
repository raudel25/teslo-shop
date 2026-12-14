import { Address } from ".";

export interface Image {
  url: string;
  id: string;
}

export interface ProductVariant {
  size: Size;
  stock: number;
}

export interface Product {
  id: string;
  description: string;
  images: Image[];
  price: number;
  // Sizes the product is offered in, ordered from smallest to largest.
  variants: ProductVariant[];
  slug: string;
  title: string;
  categoryId: string;
  category: string;
}

export interface Category {
  id: string;
  isMain: boolean;
  slug: string;
  label: string;
  title: string;
  subTitle: string | null;
}

export interface CartProduct {
  id: string;
  slug: string;
  quantity: number;
  size: Size;
  price: number;
  title: string;
  image?: string;
  // Stock of this size when it was added to the cart.
  inStock: number;
}

export type OrderStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export interface OrderEvent {
  status: OrderStatus;
  note: string | null;
  createdAt: Date;
}

export interface Order {
  id: string;
  status: OrderStatus;
  // Status changes, oldest first.
  events: OrderEvent[];
  // Unpaid orders hold their stock until then.
  reservedUntil: Date | null;
  paidAt: Date | null;

  createdAt: Date;
  updatedAt: Date;

  userId: string;

  // Percentage, e.g. 15 for 15%
  tax: number;

  orderProducts: CartProduct[];

  deliveryAddress: Address;
}


export type Size = "XS" | "S" | "M" | "L" | "XL" | "XXL" | "XXXL";
