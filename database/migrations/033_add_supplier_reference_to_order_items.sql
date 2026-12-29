
BEGIN;

ALTER TABLE order_items
ADD COLUMN supplier_id BIGINT,
ADD COLUMN supplier_product_id BIGINT;

-- Supplier must own the selected supplier product.
ALTER TABLE order_items
ADD CONSTRAINT fk_order_items_supplier_product_pair
FOREIGN KEY (supplier_product_id, supplier_id)
REFERENCES supplier_products(id, supplier_id)
ON DELETE RESTRICT;

-- Supplier product must belong to the purchased product.
ALTER TABLE order_items
ADD CONSTRAINT fk_order_items_supplier_product_consistency
FOREIGN KEY (supplier_product_id, product_id)
REFERENCES supplier_products(id, product_id)
ON DELETE RESTRICT;

CREATE INDEX idx_order_items_supplier_id
ON order_items(supplier_id);

CREATE INDEX idx_order_items_supplier_product_id
ON order_items(supplier_product_id);

COMMIT;
