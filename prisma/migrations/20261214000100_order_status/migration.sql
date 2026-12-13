-- Order lifecycle: a status per order and the history of its changes.

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "status" "OrderStatus" NOT NULL DEFAULT 'pending';

-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "orderId" TEXT NOT NULL,

    CONSTRAINT "OrderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderEvent_orderId_createdAt_idx" ON "OrderEvent"("orderId", "createdAt");

-- AddForeignKey
ALTER TABLE "OrderEvent" ADD CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing orders: paid ones become "paid", the rest stay "pending", and the
-- timeline starts with their creation and, if any, their payment.
UPDATE "Order" SET "status" = 'paid' WHERE "paidAt" IS NOT NULL;

INSERT INTO "OrderEvent" ("id", "status", "createdAt", "orderId")
SELECT gen_random_uuid()::text, 'pending', "createdAt", "id" FROM "Order";

INSERT INTO "OrderEvent" ("id", "status", "createdAt", "orderId")
SELECT gen_random_uuid()::text, 'paid', "paidAt", "id" FROM "Order" WHERE "paidAt" IS NOT NULL;
