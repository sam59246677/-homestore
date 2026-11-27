
CREATE TABLE orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL,

    order_number VARCHAR(50) NOT NULL UNIQUE,

    status VARCHAR(30) NOT NULL DEFAULT 'pending',

    subtotal NUMERIC(18, 2) NOT NULL,

    discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,

    shipping_cost NUMERIC(18, 2) NOT NULL DEFAULT 0,

    total_amount NUMERIC(18, 2) NOT NULL,

    currency VARCHAR(10) NOT NULL DEFAULT 'TOMAN',

    customer_note TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_orders_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_orders_status
        CHECK (
            status IN (
                'pending',
                'confirmed',
                'processing',
                'shipped',
                'delivered',
                'cancelled'
            )
        ),

    CONSTRAINT chk_orders_amounts
        CHECK (
            subtotal >= 0
            AND discount_amount >= 0
            AND shipping_cost >= 0
            AND total_amount >= 0
        ),

    CONSTRAINT chk_orders_total
        CHECK (
            total_amount =
            subtotal - discount_amount + shipping_cost
        )
);

CREATE INDEX idx_orders_user_id
ON orders(user_id);

CREATE INDEX idx_orders_status
ON orders(status);

CREATE INDEX idx_orders_created_at
ON orders(created_at);