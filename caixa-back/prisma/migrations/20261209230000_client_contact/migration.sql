-- AlterTable: "Como lembrar" and WhatsApp of a client (both optional).
ALTER TABLE "clients" ADD COLUMN "note" TEXT,
ADD COLUMN "phone" TEXT;
