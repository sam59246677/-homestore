
ALTER TABLE suppliers
ADD COLUMN IF NOT EXISTS user_id BIGINT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_user_id
ON suppliers(user_id);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'suppliers'::regclass
          AND conname = 'fk_suppliers_user'
    ) THEN
        ALTER TABLE suppliers
        ADD CONSTRAINT fk_suppliers_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT;
    END IF;
END $$;
