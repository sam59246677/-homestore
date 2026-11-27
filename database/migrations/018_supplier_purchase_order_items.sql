
CREATE TABLE supplier_purchase_order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    purchase_order_id BIGINT NOT NULL,

    order_item_id BIGINT NOT NULL,

    supplier_product_id BIGINT NOT NULL,

    quantity INTEGER NOT NULL,

    unit_purchase_price NUMERIC(18, 2) NOT NULL,

    line_total NUMERIC(18, 2) NOT NULL,

    currency VARCHAR(10) NOT NULL DEFAULT 'TOMAN',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_purchase_order_items_order
        FOREIGN KEY (purchase_order_id)
        REFERENCES supplier_purchase_orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_purchase_order_items_order_item
        FOREIGN KEY (order_item_id)
        REFERENCES order_items(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_purchase_order_items_supplier_product
        FOREIGN KEY (supplier_product_id)
        REFERENCES supplier_products(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_purchase_order_order_item
        UNIQUE (purchase_order_id, order_item_id),

    CONSTRAINT chk_purchase_order_item_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_purchase_order_item_price
        CHECK (unit_purchase_price >= 0),

    CONSTRAINT chk_purchase_order_item_total
        CHECK (line_total = quantity * unit_purchase_price)
);

CREATE INDEX idx_purchase_order_items_purchase_order
ON supplier_purchase_order_items(purchase_order_id);

CREATE INDEX idx_purchase_order_items_order_item
ON supplier_purchase_order_items(order_item_id);

CREATE INDEX idx_purchase_order_items_supplier_product
ON supplier_purchase_order_items(supplier_product_id);