-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "split_cents" INTEGER,
ADD COLUMN     "split_method" "PaymentMethod",
ALTER COLUMN "payment_method" DROP NOT NULL;

-- AlterTable
ALTER TABLE "fixed_bills" ADD COLUMN     "end_month" TEXT;

-- CreateTable
CREATE TABLE "fixed_bill_skips" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "fixed_bill_id" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "bill_name" TEXT NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_bill_skips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fixed_bill_skips_shop_id_idx" ON "fixed_bill_skips"("shop_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_bill_skips_fixed_bill_id_month_key" ON "fixed_bill_skips"("fixed_bill_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_bill_skips_id_shop_id_key" ON "fixed_bill_skips"("id", "shop_id");

-- AddForeignKey
ALTER TABLE "fixed_bill_skips" ADD CONSTRAINT "fixed_bill_skips_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_bill_skips" ADD CONSTRAINT "fixed_bill_skips_fixed_bill_id_shop_id_fkey" FOREIGN KEY ("fixed_bill_id", "shop_id") REFERENCES "fixed_bills"("id", "shop_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_bill_skips" ADD CONSTRAINT "fixed_bill_skips_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ───────────── Rules the Prisma schema cannot express (see docs/ARCHITECTURE.md) ─────────────

-- Cortesia: an appointment can be free (total 0, no payment method). A paid one has a method.
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_total_positive";
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_total_not_negative" CHECK ("total_cents" >= 0);
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_courtesy_no_method" CHECK (("total_cents" = 0) = ("payment_method" IS NULL));
ALTER TABLE "appointment_items" DROP CONSTRAINT "appointment_items_price_positive";
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_price_not_negative" CHECK ("price_cents" >= 0);

-- Split payment: the second part comes with its method, is less than the total and uses another method.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_split_pair" CHECK (("split_method" IS NULL) = ("split_cents" IS NULL));
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_split_valid" CHECK (
  "split_cents" IS NULL OR ("split_cents" > 0 AND "split_cents" < "total_cents" AND "payment_method" IS NOT NULL AND "split_method" <> "payment_method")
);

-- Fixed bills: the last month is a month, not before the first one.
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_end_month_format" CHECK ("end_month" IS NULL OR "end_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_end_after_start" CHECK ("end_month" IS NULL OR "end_month" >= "start_month");

-- "Não houve este mês": a valid month.
ALTER TABLE "fixed_bill_skips" ADD CONSTRAINT "fixed_bill_skips_month_format" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
