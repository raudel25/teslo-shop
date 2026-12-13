-- Stock per size: each (product, size) pair becomes a variant with its own stock.

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "size" "Size" NOT NULL,
    "stock" INTEGER NOT NULL,
    "productId" TEXT NOT NULL,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id"),
    -- Last line of defense against overselling; Prisma can't express it.
    CONSTRAINT "ProductVariant_stock_check" CHECK ("stock" >= 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_productId_size_key" ON "ProductVariant"("productId", "size");

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Move existing data before dropping the old columns. The previous stock
-- was per product, so it's split evenly across its sizes, giving the
-- remainder to the first sizes (e.g. 7 units in 3 sizes -> 3, 2, 2).
INSERT INTO "ProductVariant" ("id", "productId", "size", "stock")
SELECT
    gen_random_uuid()::text,
    p."id",
    s.size,
    p."inStock" / cardinality(p."sizes")
        + CASE WHEN s.ord <= p."inStock" % cardinality(p."sizes") THEN 1 ELSE 0 END
FROM "Product" p
CROSS JOIN LATERAL unnest(p."sizes") WITH ORDINALITY AS s(size, ord)
WHERE cardinality(p."sizes") > 0;

-- AlterTable
ALTER TABLE "Product" DROP COLUMN "inStock",
DROP COLUMN "sizes";
