-- Prompt 30: dish pricing options (portions, dry / gravy), dish type, second photo; the option chosen on an order.
-- CreateEnum
CREATE TYPE "DishPricing" AS ENUM ('SINGLE', 'PORTIONS', 'DRY_GRAVY');

-- CreateEnum
CREATE TYPE "DishType" AS ENUM ('STANDARD', 'REGULAR', 'SPECIAL', 'SEASONAL', 'BOTH');

-- AlterTable
ALTER TABLE "Dish" ADD COLUMN     "availableFrom" DATE,
ADD COLUMN     "availableTo" DATE,
ADD COLUMN     "dishType" "DishType" NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "pricing" "DishPricing" NOT NULL DEFAULT 'SINGLE',
ADD COLUMN     "specialPriceInPaise" INTEGER,
ADD COLUMN     "topImageUrl" TEXT,
ADD COLUMN     "typeTag" TEXT;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "optionName" TEXT;

-- CreateTable
CREATE TABLE "DishOption" (
    "id" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceInPaise" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DishOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DishOption_dishId_idx" ON "DishOption"("dishId");

-- AddForeignKey
ALTER TABLE "DishOption" ADD CONSTRAINT "DishOption_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE CASCADE ON UPDATE CASCADE;

