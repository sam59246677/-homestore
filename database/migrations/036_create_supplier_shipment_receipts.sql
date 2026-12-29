BEGIN;

CREATE TABLE supplier_shipment_receipts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    shipment_item_id BIGINT NOT NULL,

    quantity INTEGER NOT NULL,

    received_by BIGINT NOT NULL,

    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_shipment_receipt_quantity
        CHECK (quantity > 0),

    CONSTRAINT fk_shipment_receipt_item
        FOREIGN KEY (shipment_item_id)
        REFERENCES supplier_shipment_items(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_shipment_receipt_user
        FOREIGN KEY (received_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_shipment_receipts_item
    ON supplier_shipment_receipts(shipment_item_id);

CREATE INDEX idx_shipment_receipts_received_by
    ON supplier_shipment_receipts(received_by);

CREATE INDEX idx_shipment_receipts_received_at
    ON supplier_shipment_receipts(received_at);

COMMIT;