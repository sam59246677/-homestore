BEGIN;

-- 1. تغییر وضعیت پیش‌فرض سفارش خرید
ALTER TABLE supplier_purchase_orders
ALTER COLUMN status SET DEFAULT 'pending';

-- 2. اصلاح محدودیت وضعیت‌های مجاز
ALTER TABLE supplier_purchase_orders
DROP CONSTRAINT chk_purchase_order_status;

ALTER TABLE supplier_purchase_orders
ADD CONSTRAINT chk_purchase_order_status
CHECK (
    status IN (
        'pending',
        'placed',
        'held',
        'partially_shipped',
        'completed',
        'cancelled'
    )
);

-- 3. ایجاد جدول ثبت تلاش‌های ارسال سفارش خرید
CREATE TABLE supplier_purchase_attempts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    purchase_order_id BIGINT NOT NULL,

    attempt_number INTEGER NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'started',

    idempotency_key VARCHAR(255) NOT NULL,

    request_payload JSONB,

    response_payload JSONB,

    error_code VARCHAR(100),

    error_message TEXT,

    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- هر تلاش باید شماره مثبت داشته باشد
    CONSTRAINT chk_purchase_attempt_number
        CHECK (attempt_number > 0),

    -- وضعیت‌های مجاز تلاش
    CONSTRAINT chk_purchase_attempt_status
        CHECK (
            status IN (
                'started',
                'succeeded',
                'failed'
            )
        ),

    -- جلوگیری از ثبت دوباره شماره تلاش برای یک سفارش
    CONSTRAINT uq_purchase_attempt_number
        UNIQUE (purchase_order_id, attempt_number),

    -- جلوگیری از استفاده مجدد از کلید یکتاساز
    CONSTRAINT uq_purchase_attempt_idempotency
        UNIQUE (idempotency_key),

    -- ارتباط با سفارش خرید
    CONSTRAINT fk_purchase_attempt_order
        FOREIGN KEY (purchase_order_id)
        REFERENCES supplier_purchase_orders(id)
        ON DELETE RESTRICT,

    -- تلاش‌های پایان‌یافته باید زمان پایان داشته باشند
    CONSTRAINT chk_purchase_attempt_completion
        CHECK (
            (
                status = 'started'
                AND completed_at IS NULL
            )
            OR
            (
                status IN ('succeeded', 'failed')
                AND completed_at IS NOT NULL
            )
        )
);

-- 4. جلوگیری از اجرای هم‌زمان چند تلاش فعال برای یک سفارش
CREATE UNIQUE INDEX uq_purchase_attempt_one_started
ON supplier_purchase_attempts (purchase_order_id)
WHERE status = 'started';

COMMIT;