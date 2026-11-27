
CREATE TABLE supplier_shipment_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    shipment_id BIGINT NOT NULL,

    purchase_order_item_id BIGINT NOT NULL,

    quantity INTEGER NOT NULL,

    received_quantity INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_shipment_items_shipment
        FOREIGN KEY (shipment_id)
        REFERENCES supplier_shipments(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_shipment_items_purchase_order_item
        FOREIGN KEY (purchase_order_item_id)
        REFERENCES supplier_purchase_order_items(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_shipment_purchase_order_item
        UNIQUE (shipment_id, purchase_order_item_id),

    CONSTRAINT chk_shipment_item_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_shipment_item_received_quantity
        CHECK (
            received_quantity >= 0
            AND received_quantity <= quantity
        )
);

CREATE INDEX idx_shipment_items_shipment_id
ON supplier_shipment_items(shipment_id);

CREATE INDEX idx_shipment_items_purchase_order_item
ON supplier_shipment_items(purchase_order_item_id);