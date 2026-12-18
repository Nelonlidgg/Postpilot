-- AlterEnum
ALTER TYPE "ContentStatus" ADD VALUE 'PROCESSING';

-- AlterTable
ALTER TABLE "content_posts" ADD COLUMN     "attemptCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN     "nextRetryAt" TIMESTAMP(3),
ADD COLUMN     "processingStartedAt" TIMESTAMP(3);
