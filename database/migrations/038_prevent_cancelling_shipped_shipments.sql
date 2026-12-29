BEGIN;

CREATE OR REPLACE FUNCTION prevent_invalid_shipment_status_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN

    IF OLD.status = 'cancelled'
       AND NEW.status <> 'cancelled' THEN

        RAISE EXCEPTION
            'A cancelled shipment cannot be reactivated.';
    END IF;

    IF NEW.status = 'cancelled'
       AND OLD.status <> 'pending' THEN

        RAISE EXCEPTION
            'Only pending shipments can be cancelled.';
    END IF;

    IF NEW.status = 'cancelled'
       AND EXISTS (
           SELECT 1
           FROM supplier_shipment_items
           WHERE shipment_id = OLD.id
             AND received_quantity > 0
       ) THEN

        RAISE EXCEPTION
            'A shipment with received items cannot be cancelled.';
    END IF;

    RETURN NEW;
END;
$$;

COMMIT;