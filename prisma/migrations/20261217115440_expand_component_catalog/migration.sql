-- AlterTable
ALTER TABLE "Build" ADD COLUMN     "currency" TEXT;

-- AlterTable
ALTER TABLE "Component" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "currency" TEXT,
ADD COLUMN     "specifications" JSONB;
