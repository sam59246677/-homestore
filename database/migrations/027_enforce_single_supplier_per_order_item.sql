
BEGIN;

-- 1. بررسی اطلاعات قبلی
-- یک order_item نباید به چند سفارش خرید متصل شده باشد.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM supplier_purchase_order_items
        GROUP BY order_item_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'An order item is assigned to multiple supplier purchase orders.';
    END IF;


    -- مقدار خرید باید با مقدار سفارش مشتری برابر باشد.
    IF EXISTS (
        SELECT 1
        FROM supplier_purchase_order_items AS poi
        JOIN order_items AS oi
            ON oi.id = poi.order_item_id
        WHERE poi.quantity <> oi.quantity
    ) THEN
        RAISE EXCEPTION
            'Supplier purchase quantity does not match customer order quantity.';
    END IF;
END;
$$;


-- 2. هر آیتم سفارش مشتری فقط یک بار
-- می‌تواند در سفارش خرید تأمین‌کننده ظاهر شود.

ALTER TABLE supplier_purchase_order_items
ADD CONSTRAINT uq_poi_order_item
UNIQUE (order_item_id);


-- 3. تابع کنترل مقدار خرید از تأمین‌کننده

CREATE OR REPLACE FUNCTION check_supplier_purchase_quantity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_quantity INTEGER;
BEGIN

    -- قفل کردن ردیف سفارش مشتری
    -- برای جلوگیری از تغییر هم‌زمان مقدار سفارش

    SELECT quantity
    INTO v_order_quantity
    FROM order_items
    WHERE id = NEW.order_item_id
    FOR UPDATE;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Customer order item % does not exist.',
            NEW.order_item_id;
    END IF;


    -- مقدار خرید از تأمین‌کننده باید دقیقاً برابر باشد.

    IF NEW.quantity <> v_order_quantity THEN
        RAISE EXCEPTION
            'Supplier purchase quantity (%) must equal customer order quantity (%).',
            NEW.quantity,
            v_order_quantity;
    END IF;


    RETURN NEW;

END;
$$;


-- 4. اجرای کنترل هنگام ثبت یا تغییر آیتم سفارش خرید

CREATE TRIGGER trg_check_supplier_purchase_quantity
BEFORE INSERT OR UPDATE OF order_item_id, quantity
ON supplier_purchase_order_items
FOR EACH ROW
EXECUTE FUNCTION check_supplier_purchase_quantity();


-- 5. جلوگیری از تغییر تعداد سفارش مشتری
-- پس از اینکه به تأمین‌کننده اختصاص داده شده است.

CREATE OR REPLACE FUNCTION prevent_order_quantity_mismatch()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    IF NEW.quantity <> OLD.quantity
       AND EXISTS (
           SELECT 1
           FROM supplier_purchase_order_items
           WHERE order_item_id = OLD.id
       ) THEN

        RAISE EXCEPTION
            'Order quantity cannot be changed after supplier assignment.';

    END IF;


    RETURN NEW;

END;
$$;


-- 6. اجرای کنترل هنگام تغییر تعداد سفارش مشتری

CREATE TRIGGER trg_prevent_order_quantity_mismatch
BEFORE UPDATE OF quantity
ON order_items
FOR EACH ROW
EXECUTE FUNCTION prevent_order_quantity_mismatch();


COMMIT;
