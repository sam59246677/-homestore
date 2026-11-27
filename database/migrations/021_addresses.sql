
CREATE TABLE addresses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL,

    title VARCHAR(100),

    recipient_name VARCHAR(150) NOT NULL,

    recipient_phone VARCHAR(30) NOT NULL,

    province VARCHAR(100) NOT NULL,

    city VARCHAR(100) NOT NULL,

    postal_code VARCHAR(20),

    street_address TEXT NOT NULL,

    plaque VARCHAR(20),

    unit VARCHAR(20),

    is_default BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_addresses_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_addresses_user_id
ON addresses(user_id);

CREATE UNIQUE INDEX uq_addresses_one_default_per_user
ON addresses(user_id)
WHERE is_default = TRUE;