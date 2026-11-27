
BEGIN;

-- مرحله 1: افزودن ستون supplier_id در صورت نبودن آن

ALTER TABLE supplier_purchase_order_items
ADD COLUMN IF NOT EXISTS supplier_id BIGINT;

ALTER TABLE supplier_shipment_items
ADD COLUMN IF NOT EXISTS supplier_id BIGINT;


-- مرحله 2: تکمیل supplier_id از جدول‌های والد

UPDATE supplier_purchase_order_items AS poi
SET supplier_id = po.supplier_id
FROM supplier_purchase_orders AS po
WHERE poi.purchase_order_id = po.id
  AND poi.supplier_id IS NULL;

UPDATE supplier_shipment_items AS si
SET supplier_id = s.supplier_id
FROM supplier_shipments AS s
WHERE si.shipment_id = s.id
  AND si.supplier_id IS NULL;


-- مرحله 3: اجباری کردن supplier_id

ALTER TABLE supplier_purchase_order_items
ALTER COLUMN supplier_id SET NOT NULL;

ALTER TABLE supplier_shipment_items
ALTER COLUMN supplier_id SET NOT NULL;


-- مرحله 4: ایجاد کلیدهای یکتای مرکب

ALTER TABLE supplier_purchase_orders
ADD CONSTRAINT uq_po_id_supplier_pair
UNIQUE (id, supplier_id);

ALTER TABLE supplier_products
ADD CONSTRAINT uq_sp_id_supplier_pair
UNIQUE (id, supplier_id);

ALTER TABLE supplier_shipments
ADD CONSTRAINT uq_shipment_id_supplier_pair
UNIQUE (id, supplier_id);

ALTER TABLE supplier_purchase_order_items
ADD CONSTRAINT uq_poi_id_supplier_pair
UNIQUE (id, supplier_id);


-- مرحله 5: کنترل تأمین‌کننده سفارش خرید

ALTER TABLE supplier_purchase_order_items
ADD CONSTRAINT fk_poi_order_supplier_pair
FOREIGN KEY (purchase_order_id, supplier_id)
REFERENCES supplier_purchase_orders (id, supplier_id);

ALTER TABLE supplier_purchase_order_items
ADD CONSTRAINT fk_poi_product_supplier_pair
FOREIGN KEY (supplier_product_id, supplier_id)
REFERENCES supplier_products (id, supplier_id);


-- مرحله 6: کنترل تأمین‌کننده محموله

ALTER TABLE supplier_shipment_items
ADD CONSTRAINT fk_si_shipment_supplier_pair
FOREIGN KEY (shipment_id, supplier_id)
REFERENCES supplier_shipments (id, supplier_id);

ALTER TABLE supplier_shipment_items
ADD CONSTRAINT fk_si_poi_supplier_pair
FOREIGN KEY (purchase_order_item_id, supplier_id)
REFERENCES supplier_purchase_order_items (id, supplier_id);

COMMIT;
