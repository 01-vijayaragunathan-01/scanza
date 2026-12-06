-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "servedAt" TIMESTAMP(3),
ADD COLUMN     "servedById" TEXT;

-- CreateIndex
CREATE INDEX "Order_restaurantId_waiterId_createdAt_idx" ON "Order"("restaurantId", "waiterId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_restaurantId_servedById_servedAt_idx" ON "Order"("restaurantId", "servedById", "servedAt");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_servedById_fkey" FOREIGN KEY ("servedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
