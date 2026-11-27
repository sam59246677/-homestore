BEGIN;

-- هر سفارش فقط می‌تواند یک پرداخت موفق داشته باشد
CREATE UNIQUE INDEX uq_payments_one_successful_per_order
ON payments (order_id)
WHERE status = 'successful';

COMMIT;