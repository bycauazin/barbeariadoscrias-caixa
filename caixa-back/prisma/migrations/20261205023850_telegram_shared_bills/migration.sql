-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('RENT', 'BLADES', 'PRODUCTS', 'ELECTRICITY', 'WATER', 'INTERNET', 'CLEANING', 'MAINTENANCE', 'OTHER');

-- AlterEnum
ALTER TYPE "AuthTokenPurpose" ADD VALUE 'TELEGRAM_LINK';

-- AlterTable
ALTER TABLE "history_actions" ADD COLUMN     "shared_bills" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "shop_expenses" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "paid_by" UUID,
    "paid_by_name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "fixed_bill_id" UUID,
    "bill_month" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shop_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_shares" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "expense_id" UUID NOT NULL,
    "user_id" UUID,
    "user_name" TEXT NOT NULL,
    "share_cents" INTEGER NOT NULL,

    CONSTRAINT "expense_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixed_bills" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "due_day" INTEGER NOT NULL,
    "start_month" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixed_bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "from_user_id" UUID,
    "from_name" TEXT NOT NULL,
    "to_user_id" UUID,
    "to_name" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_links" (
    "user_id" UUID NOT NULL,
    "chat_id" BIGINT NOT NULL,
    "username" TEXT,
    "linked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_links_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "telegram_drafts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shop_expenses_shop_id_date_idx" ON "shop_expenses"("shop_id", "date");

-- CreateIndex
CREATE INDEX "shop_expenses_paid_by_idx" ON "shop_expenses"("paid_by");

-- CreateIndex
CREATE INDEX "shop_expenses_fixed_bill_id_idx" ON "shop_expenses"("fixed_bill_id");

-- CreateIndex
CREATE UNIQUE INDEX "shop_expenses_id_shop_id_key" ON "shop_expenses"("id", "shop_id");

-- CreateIndex
CREATE INDEX "expense_shares_shop_id_user_id_idx" ON "expense_shares"("shop_id", "user_id");

-- CreateIndex
CREATE INDEX "expense_shares_expense_id_idx" ON "expense_shares"("expense_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_shares_id_shop_id_key" ON "expense_shares"("id", "shop_id");

-- CreateIndex
CREATE INDEX "fixed_bills_shop_id_idx" ON "fixed_bills"("shop_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_bills_id_shop_id_key" ON "fixed_bills"("id", "shop_id");

-- CreateIndex
CREATE INDEX "settlements_shop_id_date_idx" ON "settlements"("shop_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_id_shop_id_key" ON "settlements"("id", "shop_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_links_chat_id_key" ON "telegram_links"("chat_id");

-- CreateIndex
CREATE INDEX "telegram_drafts_user_id_idx" ON "telegram_drafts"("user_id");

-- CreateIndex
CREATE INDEX "telegram_drafts_expires_at_idx" ON "telegram_drafts"("expires_at");

-- AddForeignKey
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_paid_by_fkey" FOREIGN KEY ("paid_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_fixed_bill_id_shop_id_fkey" FOREIGN KEY ("fixed_bill_id", "shop_id") REFERENCES "fixed_bills"("id", "shop_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_expense_id_shop_id_fkey" FOREIGN KEY ("expense_id", "shop_id") REFERENCES "shop_expenses"("id", "shop_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_drafts" ADD CONSTRAINT "telegram_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ───────────── Rules the Prisma schema cannot express (see docs/ARCHITECTURE.md) ─────────────

-- Shared expenses: positive amount, a description, a fixed bill's month only with its bill,
-- and one payment per fixed bill and month.
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_description_length" CHECK (char_length(btrim("description")) BETWEEN 1 AND 80);
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_bill_month_pair" CHECK (("fixed_bill_id" IS NULL) = ("bill_month" IS NULL));
ALTER TABLE "shop_expenses" ADD CONSTRAINT "shop_expenses_bill_month_format" CHECK ("bill_month" IS NULL OR "bill_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
CREATE UNIQUE INDEX "shop_expenses_one_payment_per_bill_month" ON "shop_expenses" ("fixed_bill_id", "bill_month") WHERE "fixed_bill_id" IS NOT NULL;

-- Each part is zero or more (the payer's part can be the largest, never negative).
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_share_not_negative" CHECK ("share_cents" >= 0);

-- Fixed bills: positive amount, due day 1–31, a name, a valid first month.
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_due_day_range" CHECK ("due_day" BETWEEN 1 AND 31);
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_name_length" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60);
ALTER TABLE "fixed_bills" ADD CONSTRAINT "fixed_bills_start_month_format" CHECK ("start_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

-- Settlements: positive amount, between two different people.
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_two_people" CHECK ("from_user_id" IS NULL OR "to_user_id" IS NULL OR "from_user_id" <> "to_user_id");
