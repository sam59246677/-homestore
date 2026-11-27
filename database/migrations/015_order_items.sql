
CREATE TABLE order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    order_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,

    quantity INTEGER NOT NULL,

    unit_price NUMERIC(18, 2) NOT NULL,

    supplier_purchase_price NUMERIC(18, 2) NOT NULL,

    margin_percent NUMERIC(5, 2) NOT NULL,

    line_total NUMERIC(18, 2) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_order_items_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_order_items_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_order_product
        UNIQUE (order_id, product_id),

    CONSTRAINT chk_order_items_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_order_items_prices
        CHECK (
            unit_price >= 0
            AND supplier_purchase_price >= 0
            AND margin_percent >= 0
        ),

    CONSTRAINT chk_order_items_line_total
        CHECK (line_total = unit_price * quantity)
);

CREATE INDEX idx_order_items_product_id
ON order_items(product_id);

CREATE INDEX idx_order_items_order_id
ON order_items(order_id);