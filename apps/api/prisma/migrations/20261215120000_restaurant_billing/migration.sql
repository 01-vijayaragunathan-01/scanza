-- Prompt 23: billing settings & compliance (one row per restaurant; GSTIN, FSSAI, bill layout, verification).
-- CreateEnum
CREATE TYPE "PaperWidth" AS ENUM ('MM_80', 'MM_58');

-- CreateEnum
CREATE TYPE "ComplianceStatus" AS ENUM ('UNVERIFIED', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "RestaurantBilling" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "legalName" TEXT,
    "billAddress" TEXT,
    "billPhone" TEXT,
    "stateCode" TEXT,
    "gstin" TEXT,
    "fssaiNumber" TEXT,
    "fssaiExpiresOn" DATE,
    "pricesIncludeTax" BOOLEAN NOT NULL DEFAULT false,
    "billPrefix" TEXT,
    "billFooter" TEXT,
    "paperWidth" "PaperWidth" NOT NULL DEFAULT 'MM_80',
    "complianceStatus" "ComplianceStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "complianceNote" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "gstCertUrl" TEXT,
    "fssaiCertUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RestaurantBilling_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RestaurantBilling_restaurantId_key" ON "RestaurantBilling"("restaurantId");

-- CreateIndex
CREATE INDEX "RestaurantBilling_complianceStatus_idx" ON "RestaurantBilling"("complianceStatus");

-- AddForeignKey
ALTER TABLE "RestaurantBilling" ADD CONSTRAINT "RestaurantBilling_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantBilling" ADD CONSTRAINT "RestaurantBilling_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

