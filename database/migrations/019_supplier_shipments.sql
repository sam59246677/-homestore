
CREATE TABLE supplier_shipments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    supplier_id BIGINT NOT NULL,

    shipment_number VARCHAR(50) NOT NULL UNIQUE,

    status VARCHAR(30) NOT NULL DEFAULT 'pending',

    shipped_at TIMESTAMPTZ,

    received_at TIMESTAMPTZ,

    tracking_number VARCHAR(100),

    shipping_note TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_shipments_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_supplier_shipment_status
        CHECK (
            status IN (
                'pending',
                'shipped',
                'in_transit',
                'partially_received',
                'received',
                'cancelled'
            )
        ),

    CONSTRAINT chk_supplier_shipment_dates
        CHECK (
            received_at IS NULL
            OR shipped_at IS NOT NULL
        )
);

CREATE INDEX idx_supplier_shipments_supplier_id
ON supplier_shipments(supplier_id);

CREATE INDEX idx_supplier_shipments_status
ON supplier_shipments(status);