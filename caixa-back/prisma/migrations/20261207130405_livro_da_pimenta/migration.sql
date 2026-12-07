-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "owed_cents" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "tab_entries" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tab_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tab_payments" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "time" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tab_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tab_entries_shop_id_user_id_client_id_idx" ON "tab_entries"("shop_id", "user_id", "client_id");

-- CreateIndex
CREATE UNIQUE INDEX "tab_entries_id_shop_id_user_id_key" ON "tab_entries"("id", "shop_id", "user_id");

-- CreateIndex
CREATE INDEX "tab_payments_shop_id_user_id_date_idx" ON "tab_payments"("shop_id", "user_id", "date");

-- CreateIndex
CREATE INDEX "tab_payments_shop_id_user_id_client_id_idx" ON "tab_payments"("shop_id", "user_id", "client_id");

-- CreateIndex
CREATE UNIQUE INDEX "tab_payments_id_shop_id_user_id_key" ON "tab_payments"("id", "shop_id", "user_id");

-- AddForeignKey
ALTER TABLE "tab_entries" ADD CONSTRAINT "tab_entries_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tab_entries" ADD CONSTRAINT "tab_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tab_entries" ADD CONSTRAINT "tab_entries_client_id_shop_id_user_id_fkey" FOREIGN KEY ("client_id", "shop_id", "user_id") REFERENCES "clients"("id", "shop_id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_client_id_shop_id_user_id_fkey" FOREIGN KEY ("client_id", "shop_id", "user_id") REFERENCES "clients"("id", "shop_id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- ───────────── Rules the Prisma schema cannot express (see docs/ARCHITECTURE.md) ─────────────

-- Fiado: the part not paid is between 0 and the total, and someone owes it (a client).
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_owed_range" CHECK ("owed_cents" >= 0 AND "owed_cents" <= "total_cents");
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_owed_has_client" CHECK ("owed_cents" = 0 OR "client_id" IS NOT NULL);

-- A payment method exactly when something was paid at the time (a cortesia or a fiado in full have none).
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_courtesy_no_method";
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_paid_has_method" CHECK (("total_cents" - "owed_cents" = 0) = ("payment_method" IS NULL));

-- Split payment: the second part is less than what was paid at the time.
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_split_valid";
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_split_valid" CHECK (
  "split_cents" IS NULL OR ("split_cents" > 0 AND "split_cents" < "total_cents" - "owed_cents" AND "payment_method" IS NOT NULL AND "split_method" <> "payment_method")
);

-- Livro da Pimenta: amounts are positive; a payment has a clock time.
ALTER TABLE "tab_entries" ADD CONSTRAINT "tab_entries_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "tab_entries" ADD CONSTRAINT "tab_entries_note_length" CHECK ("note" IS NULL OR char_length("note") <= 200);
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_time_format" CHECK ("time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_note_length" CHECK ("note" IS NULL OR char_length("note") <= 200);
