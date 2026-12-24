-- 2026-12-24: staff sessions are tied to the restaurant whose website they signed in on.
-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "restaurantId" TEXT;

