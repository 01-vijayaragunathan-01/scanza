-- Prompt 20: EXPLAIN ANALYZE showed the order list sorting every order of the restaurant to show one page,
-- and the analytics date ranges filtering every order of the restaurant. Additive only.
CREATE INDEX "Order_restaurantId_createdAt_idx" ON "Order"("restaurantId", "createdAt");

CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");
