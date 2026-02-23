-- Make Supplier address fields optional
ALTER TABLE "Supplier" ALTER COLUMN "addressLine1" DROP NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "city" DROP NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "state" DROP NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "pinCode" DROP NOT NULL;
