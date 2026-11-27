
ALTER TABLE carts
DROP CONSTRAINT IF EXISTS carts_user_id_key;

CREATE UNIQUE INDEX uq_carts_one_active_per_user
ON carts(user_id)
WHERE status = 'active';