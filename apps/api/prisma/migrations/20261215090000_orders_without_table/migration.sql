-- Prompt 22: orders without a table (kiosk, takeaway, counter) + order type and new sources.

-- New order sources.
ALTER TYPE "OrderSource" ADD VALUE 'KIOSK';
ALTER TYPE "OrderSource" ADD VALUE 'COUNTER';

-- Dine in / takeaway. Every existing order was taken at a table, so DINE_IN.
CREATE TYPE "OrderType" AS ENUM ('DINE_IN', 'TAKEAWAY');
ALTER TABLE "Order" ADD COLUMN "orderType" "OrderType" NOT NULL DEFAULT 'DINE_IN';

-- Orders no longer need a table session (existing rows keep theirs).
ALTER TABLE "Order" ALTER COLUMN "sessionId" DROP NOT NULL;
