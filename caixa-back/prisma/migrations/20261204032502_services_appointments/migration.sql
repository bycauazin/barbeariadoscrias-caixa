-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('PIX', 'CASH', 'DEBIT', 'CREDIT');

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'scissors',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "time" TEXT NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "client_id" UUID,
    "note" TEXT,
    "total_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_items" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "service_id" UUID,
    "name" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "services_shop_id_position_idx" ON "services"("shop_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "services_id_shop_id_key" ON "services"("id", "shop_id");

-- CreateIndex
CREATE INDEX "clients_shop_id_user_id_idx" ON "clients"("shop_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "clients_id_shop_id_user_id_key" ON "clients"("id", "shop_id", "user_id");

-- CreateIndex
CREATE INDEX "appointments_shop_id_user_id_date_time_idx" ON "appointments"("shop_id", "user_id", "date", "time");

-- CreateIndex
CREATE INDEX "appointments_client_id_idx" ON "appointments"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_id_shop_id_user_id_key" ON "appointments"("id", "shop_id", "user_id");

-- CreateIndex
CREATE INDEX "appointment_items_shop_id_user_id_idx" ON "appointment_items"("shop_id", "user_id");

-- CreateIndex
CREATE INDEX "appointment_items_appointment_id_idx" ON "appointment_items"("appointment_id");

-- CreateIndex
CREATE INDEX "appointment_items_service_id_idx" ON "appointment_items"("service_id");

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_client_id_shop_id_user_id_fkey" FOREIGN KEY ("client_id", "shop_id", "user_id") REFERENCES "clients"("id", "shop_id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_appointment_id_shop_id_user_id_fkey" FOREIGN KEY ("appointment_id", "shop_id", "user_id") REFERENCES "appointments"("id", "shop_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_service_id_shop_id_fkey" FOREIGN KEY ("service_id", "shop_id") REFERENCES "services"("id", "shop_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- ───────────── Rules the Prisma schema cannot express (see docs/ARCHITECTURE.md) ─────────────

-- Services (shop level): one name per shop, whatever the case; a price above zero.
CREATE UNIQUE INDEX "services_shop_name_unique" ON "services" ("shop_id", lower(btrim("name")));
ALTER TABLE "services" ADD CONSTRAINT "services_name_length" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60);
ALTER TABLE "services" ADD CONSTRAINT "services_price_positive" CHECK ("price_cents" > 0);

-- Clients (individual): one name per barber, whatever the case.
CREATE UNIQUE INDEX "clients_user_name_unique" ON "clients" ("shop_id", "user_id", lower(btrim("name")));
ALTER TABLE "clients" ADD CONSTRAINT "clients_name_length" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60);

-- Appointments (individual): "HH:MM", a positive total.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_time_format" CHECK ("time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_total_positive" CHECK ("total_cents" > 0);
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_price_positive" CHECK ("price_cents" > 0);
ALTER TABLE "appointment_items" ADD CONSTRAINT "appointment_items_name_length" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60);
