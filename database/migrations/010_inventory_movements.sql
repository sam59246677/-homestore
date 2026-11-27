
CREATE TABLE inventory_movements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    product_id BIGINT NOT NULL,

    movement_type VARCHAR(30) NOT NULL,

    quantity INTEGER NOT NULL,

    reference_type VARCHAR(50),

    reference_id BIGINT,

    note TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_inventory_movements_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_inventory_movement_type
        CHECK (
            movement_type IN (
                'initial_stock',
                'reservation',
                'reservation_release',
                'sale',
                'restock',
                'adjustment',
                'damage',
                'loss'
            )
        ),

    CONSTRAINT chk_inventory_movement_quantity
        CHECK (quantity > 0)
);

CREATE INDEX idx_inventory_movements_product_id
ON inventory_movements(product_id);

CREATE INDEX idx_inventory_movements_created_at
ON inventory_movements(created_at);

CREATE INDEX idx_inventory_movements_reference
ON inventory_movements(reference_type, reference_id);