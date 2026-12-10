ALTER TABLE "clients" ADD COLUMN "number" SERIAL NOT NULL;
CREATE UNIQUE INDEX "clients_number_key" ON "clients" ("number");
DROP INDEX "clients_user_name_unique";
