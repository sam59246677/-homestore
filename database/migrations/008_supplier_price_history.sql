
CREATE TABLE supplier_price_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    supplier_product_id BIGINT NOT NULL,

    purchase_price NUMERIC(18, 2) NOT NULL,

    margin_percent NUMERIC(5, 2) NOT NULL,

    currency VARCHAR(10) NOT NULL DEFAULT 'TOMAN',

    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_price_history_supplier_product
        FOREIGN KEY (supplier_product_id)
        REFERENCES supplier_products(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_price_history_purchase_price
        CHECK (purchase_price >= 0),

    CONSTRAINT chk_price_history_margin
        CHECK (margin_percent >= 0)
);

CREATE INDEX idx_supplier_price_history_product
ON supplier_price_history(supplier_product_id);

CREATE INDEX idx_supplier_price_history_changed_at
ON supplier_price_history(changed_at);