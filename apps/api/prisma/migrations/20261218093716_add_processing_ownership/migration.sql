-- AlterTable
ALTER TABLE "content_posts" ADD COLUMN     "processingLeaseUntil" TIMESTAMP(3),
ADD COLUMN     "processingToken" UUID;
