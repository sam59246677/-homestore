
CREATE TABLE payments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    order_id BIGINT NOT NULL,

    amount NUMERIC(18, 2) NOT NULL,

    currency VARCHAR(10) NOT NULL DEFAULT 'TOMAN',

    status VARCHAR(20) NOT NULL DEFAULT 'pending',

    payment_method VARCHAR(50),

    transaction_reference VARCHAR(255),

    gateway_response JSONB,

    paid_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_payments_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_payments_amount
        CHECK (amount > 0),

    CONSTRAINT chk_payments_status
        CHECK (
            status IN (
                'pending',
                'successful',
                'failed',
                'refunded'
            )
        )
);

CREATE INDEX idx_payments_order_id
ON payments(order_id);

CREATE INDEX idx_payments_status
ON payments(status);

CREATE UNIQUE INDEX uq_payments_transaction_reference
ON payments(transaction_reference)
WHERE transaction_reference IS NOT NULL;