-- Prompt 21: ordering channels (QR / Waiter / Kiosk switches) + Cashier role.

-- New restaurant role.
ALTER TYPE "RestaurantRole" ADD VALUE 'CASHIER';

-- Three switches replace the single ordering mode.
ALTER TABLE "Restaurant"
  ADD COLUMN "qrOrdering" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "waiterOrdering" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "kioskOrdering" BOOLEAN NOT NULL DEFAULT false;

-- Keep every restaurant's current behaviour: CUSTOMER_ONLY -> QR only, WAITER_ONLY -> waiter only, BOTH -> QR + waiter.
UPDATE "Restaurant"
SET "qrOrdering" = ("orderingMode" <> 'WAITER_ONLY'),
    "waiterOrdering" = ("orderingMode" <> 'CUSTOMER_ONLY');

ALTER TABLE "Restaurant" DROP COLUMN "orderingMode";
DROP TYPE "OrderingMode";

-- A restaurant must always take orders some way.
ALTER TABLE "Restaurant"
  ADD CONSTRAINT "Restaurant_ordering_channel_check" CHECK ("qrOrdering" OR "waiterOrdering" OR "kioskOrdering");
