-- CreateTable
CREATE TABLE "signup_invites" (
    "id" TEXT NOT NULL,
    "label" TEXT,
    "created_by" UUID,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "used_at" TIMESTAMPTZ(3),
    "used_by" UUID,

    CONSTRAINT "signup_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "signup_invites_created_at_idx" ON "signup_invites"("created_at");

-- AddForeignKey
ALTER TABLE "signup_invites" ADD CONSTRAINT "signup_invites_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signup_invites" ADD CONSTRAINT "signup_invites_used_by_fkey" FOREIGN KEY ("used_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A note of at most 60 characters.
ALTER TABLE "signup_invites" ADD CONSTRAINT "signup_invites_label_length" CHECK ("label" IS NULL OR char_length(btrim("label")) BETWEEN 1 AND 60);
