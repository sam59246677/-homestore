
CREATE TABLE inventory (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    product_id BIGINT NOT NULL UNIQUE,

    target_stock INTEGER NOT NULL,

    on_hand INTEGER NOT NULL DEFAULT 0,

    reserved INTEGER NOT NULL DEFAULT 0,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_inventory_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_inventory_target_stock
        CHECK (target_stock > 0),

    CONSTRAINT chk_inventory_on_hand
        CHECK (on_hand >= 0),

    CONSTRAINT chk_inventory_reserved
        CHECK (reserved >= 0 AND reserved <= on_hand)
);