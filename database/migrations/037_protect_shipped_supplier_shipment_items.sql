
BEGIN;

CREATE OR REPLACE FUNCTION protect_shipped_supplier_shipment_items()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_shipment_id BIGINT;
    v_shipment_status VARCHAR(30);
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_shipment_id := OLD.shipment_id;
    ELSE
        v_shipment_id := NEW.shipment_id;
    END IF;

    -- Lock the parent shipment to prevent concurrent changes
    SELECT status
    INTO v_shipment_status
    FROM supplier_shipments
    WHERE id = v_shipment_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Shipment % does not exist.', v_shipment_id;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF v_shipment_status <> 'pending' THEN
            RAISE EXCEPTION
                'Items can only be added to pending shipments.';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF v_shipment_status <> 'pending' THEN
            RAISE EXCEPTION
                'Items can only be deleted from pending shipments.';
        END IF;

        RETURN OLD;
    END IF;

    -- An item cannot be moved to another shipment.
    IF NEW.shipment_id IS DISTINCT FROM OLD.shipment_id THEN
        RAISE EXCEPTION
            'A shipment item cannot be moved to another shipment.';
    END IF;

    -- Quantity and purchase order assignment are immutable after shipping.
    IF v_shipment_status <> 'pending'
       AND (
           NEW.quantity IS DISTINCT FROM OLD.quantity
           OR NEW.purchase_order_item_id
              IS DISTINCT FROM OLD.purchase_order_item_id
           OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
       ) THEN
        RAISE EXCEPTION
            'Shipment items cannot be modified after shipment.';
    END IF;

    -- received_quantity remains updateable for partial receipts.
    IF NEW.received_quantity IS DISTINCT FROM OLD.received_quantity
       AND v_shipment_status NOT IN (
           'shipped',
           'in_transit',
           'partially_received'
       ) THEN
        RAISE EXCEPTION
            'Items can only be received after shipment.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_shipped_supplier_shipment_items
BEFORE INSERT OR UPDATE OR DELETE
ON supplier_shipment_items
FOR EACH ROW
EXECUTE FUNCTION protect_shipped_supplier_shipment_items();

COMMIT;
