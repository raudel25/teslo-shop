-- Unpaid orders hold their stock for a limited time.

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "paypalCaptureId" TEXT,
ADD COLUMN     "reservedUntil" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Order_status_reservedUntil_idx" ON "Order"("status", "reservedUntil");


-- Existing unpaid orders held their stock with no limit: their reservation
-- ended 15 minutes after they were created, so the next expiration run
-- cancels them and returns their units to stock.
UPDATE "Order" SET "reservedUntil" = "createdAt" + interval '15 minutes' WHERE "status" = 'pending';
