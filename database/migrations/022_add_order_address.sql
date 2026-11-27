
ALTER TABLE orders
ADD COLUMN address_id BIGINT,

ADD COLUMN shipping_recipient_name VARCHAR(150),

ADD COLUMN shipping_recipient_phone VARCHAR(30),

ADD COLUMN shipping_province VARCHAR(100),

ADD COLUMN shipping_city VARCHAR(100),

ADD COLUMN shipping_postal_code VARCHAR(20),

ADD COLUMN shipping_street_address TEXT,

ADD COLUMN shipping_plaque VARCHAR(20),

ADD COLUMN shipping_unit VARCHAR(20);

ALTER TABLE orders
ADD CONSTRAINT fk_orders_address
FOREIGN KEY (address_id)
REFERENCES addresses(id)
ON DELETE RESTRICT;