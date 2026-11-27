ALTER TABLE supplier_products
ALTER COLUMN currency SET DEFAULT 'TOMAN';

UPDATE supplier_products
SET currency = 'TOMAN'
WHERE currency = 'IRR';
