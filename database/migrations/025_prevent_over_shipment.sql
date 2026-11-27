
BEGIN;

-- بررسی اطلاعات موجود پیش از فعال کردن قانون جدید
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM supplier_shipment_items AS si
        JOIN supplier_shipments AS s
            ON s.id = si.shipment_id
        JOIN supplier_purchase_order_items AS poi
            ON poi.id = si.purchase_order_item_id
        WHERE s.status <> 'cancelled'
        GROUP BY si.purchase_order_item_id, poi.quantity
        HAVING SUM(si.quantity) > poi.quantity
    ) THEN
        RAISE EXCEPTION
            'Existing shipment quantities exceed purchased quantities.';
    END IF;
END;
$$;


-- تابع کنترل مقدار ارسال‌شده
CREATE OR REPLACE FUNCTION check_supplier_shipment_quantity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_purchased_quantity BIGINT;
    v_allocated_quantity BIGINT;
    v_exclude_id BIGINT := NULL;
BEGIN

    -- جلوگیری از انتقال یک آیتم بین دو سفارش خرید
    IF TG_OP = 'UPDATE' THEN

        IF NEW.purchase_order_item_id
            IS DISTINCT FROM OLD.purchase_order_item_id THEN

            RAISE EXCEPTION
                'A shipment item cannot be moved to another purchase order item.';

        END IF;

        v_exclude_id := OLD.id;

    END IF;


    -- قفل کردن آیتم سفارش خرید
    -- برای جلوگیری از ثبت هم‌زمان بیش از مقدار مجاز
    SELECT quantity
    INTO v_purchased_quantity
    FROM supplier_purchase_order_items
    WHERE id = NEW.purchase_order_item_id
    FOR UPDATE;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Purchase order item % does not exist.',
            NEW.purchase_order_item_id;
    END IF;


    -- محاسبه مجموع مقدار تخصیص‌یافته به محموله‌های فعال
    SELECT COALESCE(SUM(si.quantity), 0)
    INTO v_allocated_quantity
    FROM supplier_shipment_items AS si
    JOIN supplier_shipments AS s
        ON s.id = si.shipment_id
    WHERE si.purchase_order_item_id = NEW.purchase_order_item_id
      AND s.status <> 'cancelled'
      AND (
          v_exclude_id IS NULL
          OR si.id <> v_exclude_id
      );


    -- جلوگیری از ارسال بیش از مقدار خریداری‌شده
    IF v_allocated_quantity + NEW.quantity
        > v_purchased_quantity THEN

        RAISE EXCEPTION
            'Shipment quantity exceeds purchased quantity. Purchased: %, Already allocated: %, New quantity: %.',
            v_purchased_quantity,
            v_allocated_quantity,
            NEW.quantity;

    END IF;


    RETURN NEW;

END;
$$;


-- ایجاد Trigger برای ثبت و تغییر آیتم محموله
CREATE TRIGGER trg_check_supplier_shipment_quantity
BEFORE INSERT OR UPDATE OF quantity, purchase_order_item_id
ON supplier_shipment_items
FOR EACH ROW
EXECUTE FUNCTION check_supplier_shipment_quantity();


-- جلوگیری از فعال کردن مجدد محموله لغوشده
-- و لغو محموله‌ای که بخشی از آن دریافت شده است
CREATE OR REPLACE FUNCTION prevent_invalid_shipment_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    IF OLD.status = 'cancelled'
       AND NEW.status <> 'cancelled' THEN

        RAISE EXCEPTION
            'A cancelled shipment cannot be reactivated.';

    END IF;


    IF NEW.status = 'cancelled'
       AND OLD.status <> 'cancelled'
       AND EXISTS (
           SELECT 1
           FROM supplier_shipment_items
           WHERE shipment_id = OLD.id
             AND received_quantity > 0
       ) THEN

        RAISE EXCEPTION
            'A shipment with received items cannot be cancelled.';

    END IF;


    RETURN NEW;

END;
$$;


CREATE TRIGGER trg_prevent_invalid_shipment_status_change
BEFORE UPDATE OF status
ON supplier_shipments
FOR EACH ROW
EXECUTE FUNCTION prevent_invalid_shipment_status_change();


COMMIT;