-- AlterTable
ALTER TABLE "content_posts" ADD COLUMN     "lastPublishError" TEXT,
ADD COLUMN     "processedAt" TIMESTAMP(3);
