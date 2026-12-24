-- Brazil localization (phase 1 of the BR fork).

-- Tax regime preset for Brazil: final prices with taxes inside, approximate
-- tax burden on the receipt (Lei 12.741/2012), CNPJ as the branch tax id.
ALTER TYPE "TaxRegime" ADD VALUE IF NOT EXISTS 'BRAZIL' BEFORE 'CUSTOM';

-- "Taxa de serviço": suggested service charge in whole percent, pre-filled
-- as the tip at checkout. NULL = off.
ALTER TABLE "branches" ADD COLUMN "serviceChargePercent" INTEGER;

-- "CPF na nota": buyer's CPF or CNPJ (digits only), printed on the receipt.
ALTER TABLE "orders" ADD COLUMN "customerTaxId" TEXT;
