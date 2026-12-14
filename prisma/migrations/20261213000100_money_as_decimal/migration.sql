-- Money as exact decimals instead of floating point.
-- AlterTable
ALTER TABLE "Order" ALTER COLUMN "tax" SET DATA TYPE DECIMAL(5,2);

-- AlterTable
ALTER TABLE "OrderProduct" ALTER COLUMN "price" SET DATA TYPE DECIMAL(10,2);

-- AlterTable
ALTER TABLE "Product" ALTER COLUMN "price" SET DATA TYPE DECIMAL(10,2);

