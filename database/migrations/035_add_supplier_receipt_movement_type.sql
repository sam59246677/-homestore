BEGIN;

ALTER TABLE inventory_movements
DROP CONSTRAINT chk_inventory_movement_type;

ALTER TABLE inventory_movements
ADD CONSTRAINT chk_inventory_movement_type
CHECK (
    movement_type IN (
        'initial_stock',
        'reservation',
        'reservation_release',
        'sale',
        'restock',
        'adjustment',
        'damage',
        'loss',
        'supplier_receipt'
    )
);

COMMIT;