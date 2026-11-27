BEGIN;

CREATE TABLE payment_webhook_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    payment_id BIGINT,

    provider VARCHAR(50) NOT NULL,

    provider_event_id VARCHAR(255) NOT NULL,

    event_type VARCHAR(100) NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'received',

    payload JSONB,

    processing_error TEXT,

    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    processed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- وضعیت‌های مجاز پردازش رویداد
    CONSTRAINT chk_payment_webhook_status
        CHECK (
            status IN (
                'received',
                'processing',
                'processed',
                'failed',
                'ignored'
            )
        ),

    -- هر رویداد از هر درگاه فقط یک بار ثبت شود
    CONSTRAINT uq_payment_webhook_provider_event
        UNIQUE (provider, provider_event_id),

    -- ارتباط اختیاری با پرداخت
    CONSTRAINT fk_payment_webhook_payment
        FOREIGN KEY (payment_id)
        REFERENCES payments(id)
        ON DELETE RESTRICT,

    -- زمان پردازش فقط برای رویدادهای پایان‌یافته
    CONSTRAINT chk_payment_webhook_processed_at
        CHECK (
            (
                status IN ('received', 'processing')
                AND processed_at IS NULL
            )
            OR
            (
                status IN ('processed', 'failed', 'ignored')
                AND processed_at IS NOT NULL
            )
        )
);

-- جست‌وجوی سریع رویدادهای مربوط به یک پرداخت
CREATE INDEX idx_payment_webhook_payment_id
ON payment_webhook_events (payment_id);

-- جست‌وجوی سریع رویدادهای پردازش‌نشده
CREATE INDEX idx_payment_webhook_pending
ON payment_webhook_events (received_at)
WHERE status IN ('received', 'failed');

COMMIT;