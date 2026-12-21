-- Prompt 32: anonymous guest feedback.
-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "overall" INTEGER NOT NULL,
    "food" INTEGER,
    "service" INTEGER,
    "cleanliness" INTEGER,
    "liked" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "improve" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "comment" TEXT,
    "tableLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Feedback_restaurantId_createdAt_idx" ON "Feedback"("restaurantId", "createdAt");

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

