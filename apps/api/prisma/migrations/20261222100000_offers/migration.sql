-- Prompt 31: offers (price cut, buy X get Y, bill discount), combo dishes, offer details on order lines and bills.
-- CreateEnum
CREATE TYPE "OfferKind" AS ENUM ('PRICE_CUT', 'BUY_X_GET_Y', 'ORDER_DISCOUNT');

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "offerDiscountPaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "offerName" TEXT;

-- AlterTable
ALTER TABLE "Dish" ADD COLUMN     "comboItems" JSONB;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "listPricePaise" INTEGER,
ADD COLUMN     "offerName" TEXT;

-- CreateTable
CREATE TABLE "Offer" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "OfferKind" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "percent" INTEGER,
    "amountPaise" INTEGER,
    "dishIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "categoryIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "buyQty" INTEGER,
    "getQty" INTEGER,
    "minOrderPaise" INTEGER,
    "maxDiscountPaise" INTEGER,
    "startsOn" DATE,
    "endsOn" DATE,
    "days" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "startTime" TEXT,
    "endTime" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Offer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Offer_restaurantId_idx" ON "Offer"("restaurantId");

-- AddForeignKey
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

