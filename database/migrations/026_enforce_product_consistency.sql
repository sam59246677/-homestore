
BEGIN;

-- مرحله اول: بررسی اطلاعات موجود
-- اگر محصول سفارش مشتری با محصول تأمین‌کننده متفاوت باشد،
-- Migration نباید اجرا شود.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM supplier_purchase_order_items AS poi
        JOIN order_items AS oi
            ON oi.id = poi.order_item_id
        JOIN supplier_products AS sp
            ON sp.id = poi.supplier_product_id
        WHERE oi.product_id <> sp.product_id
    ) THEN
        RAISE EXCEPTION
            'Product mismatch found between customer order and supplier product.';
    END IF;
END;
$$;


-- مرحله دوم: افزودن product_id به آیتم سفارش خرید
ALTER TABLE supplier_purchase_order_items
ADD COLUMN product_id BIGINT;


-- مرحله سوم: دریافت شناسه محصول از سفارش مشتری
UPDATE supplier_purchase_order_items AS poi
SET product_id = oi.product_id
FROM order_items AS oi
WHERE oi.id = poi.order_item_id;


-- مرحله چهارم: اجباری کردن product_id
ALTER TABLE supplier_purchase_order_items
ALTER COLUMN product_id SET NOT NULL;


-- مرحله پنجم: ایجاد کلیدهای یکتای مرکب

ALTER TABLE order_items
ADD CONSTRAINT uq_order_items_id_product
UNIQUE (id, product_id);

ALTER TABLE supplier_products
ADD CONSTRAINT uq_supplier_products_id_product
UNIQUE (id, product_id);


-- مرحله ششم: تطابق محصول با سفارش مشتری
ALTER TABLE supplier_purchase_order_items
ADD CONSTRAINT fk_poi_order_item_product
FOREIGN KEY (order_item_id, product_id)
REFERENCES order_items (id, product_id);


-- مرحله هفتم: تطابق محصول با محصول تأمین‌کننده
ALTER TABLE supplier_purchase_order_items
ADD CONSTRAINT fk_poi_supplier_product
FOREIGN KEY (supplier_product_id, product_id)
REFERENCES supplier_products (id, product_id);


COMMIT;
