
CREATE TABLE supplier_purchase_orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    order_id BIGINT NOT NULL,

    supplier_id BIGINT NOT NULL,

    purchase_order_number VARCHAR(50) NOT NULL UNIQUE,

    status VARCHAR(30) NOT NULL DEFAULT 'placed',

    total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,

    currency VARCHAR(10) NOT NULL DEFAULT 'TOMAN',

    placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_purchase_orders_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_purchase_orders_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_order_supplier
        UNIQUE (order_id, supplier_id),

    CONSTRAINT chk_purchase_order_status
        CHECK (
            status IN (
                'placed',
                'held',
                'partially_shipped',
                'completed',
                'cancelled'
            )
        ),

    CONSTRAINT chk_purchase_order_total
        CHECK (total_amount >= 0)
);

CREATE INDEX idx_purchase_orders_supplier_id
ON supplier_purchase_orders(supplier_id);

CREATE INDEX idx_purchase_orders_order_id
ON supplier_purchase_orders(order_id);

CREATE INDEX idx_purchase_orders_status
ON supplier_purchase_orders(status);