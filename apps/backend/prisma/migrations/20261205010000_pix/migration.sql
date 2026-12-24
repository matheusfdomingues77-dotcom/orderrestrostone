-- Pix (phase 2 of the BR fork): static BR Code payee on the restaurant.
ALTER TABLE "restaurants" ADD COLUMN "pixKey" TEXT;
ALTER TABLE "restaurants" ADD COLUMN "pixMerchantName" TEXT;
ALTER TABLE "restaurants" ADD COLUMN "pixMerchantCity" TEXT;
