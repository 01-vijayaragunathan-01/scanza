-- Prompt 33: daily counts of dish views on the restaurant websites (anonymous).
-- CreateTable
CREATE TABLE "DishViewDay" (
    "dishId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DishViewDay_pkey" PRIMARY KEY ("dishId","day")
);

-- CreateIndex
CREATE INDEX "DishViewDay_restaurantId_day_idx" ON "DishViewDay"("restaurantId", "day");

-- AddForeignKey
ALTER TABLE "DishViewDay" ADD CONSTRAINT "DishViewDay_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishViewDay" ADD CONSTRAINT "DishViewDay_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

