
CREATE TABLE supplier_products (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    supplier_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,

    purchase_price NUMERIC(18, 2) NOT NULL,

    margin_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,

    supplier_stock INTEGER NOT NULL DEFAULT 0,

    currency VARCHAR(10) NOT NULL DEFAULT 'IRR',

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_products_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_supplier_products_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_supplier_product
        UNIQUE (supplier_id, product_id),

    CONSTRAINT chk_supplier_purchase_price
        CHECK (purchase_price >= 0),

    CONSTRAINT chk_supplier_margin
        CHECK (margin_percent >= 0),

    CONSTRAINT chk_supplier_stock
        CHECK (supplier_stock >= 0)
);

CREATE INDEX idx_supplier_products_product_id
ON supplier_products(product_id);

CREATE INDEX idx_supplier_products_supplier_id
ON supplier_products(supplier_id);