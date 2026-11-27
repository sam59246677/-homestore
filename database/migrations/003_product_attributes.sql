
-- =========================================
-- HomeStore
-- Migration: 003_product_attributes
-- =========================================

-- 1. Product Attributes
CREATE TABLE product_attributes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    category_id BIGINT NOT NULL,

    name VARCHAR(150) NOT NULL,
    attribute_key VARCHAR(150) NOT NULL,

    data_type VARCHAR(20) NOT NULL,

    unit VARCHAR(50),

    is_required BOOLEAN NOT NULL DEFAULT FALSE,
    is_filterable BOOLEAN NOT NULL DEFAULT FALSE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_product_attributes_category
        FOREIGN KEY (category_id)
        REFERENCES categories(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_category_attribute_key
        UNIQUE (category_id, attribute_key),

    CONSTRAINT chk_attribute_data_type
        CHECK (data_type IN ('text', 'number', 'boolean')),

    CONSTRAINT chk_attribute_sort_order
        CHECK (sort_order >= 0)
);


-- 2. Product Attribute Values
CREATE TABLE product_attribute_values (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    product_id BIGINT NOT NULL,
    attribute_id BIGINT NOT NULL,

    value_text TEXT,
    value_number NUMERIC(18, 3),
    value_boolean BOOLEAN,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_attribute_values_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_attribute_values_attribute
        FOREIGN KEY (attribute_id)
        REFERENCES product_attributes(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_product_attribute
        UNIQUE (product_id, attribute_id),

    CONSTRAINT chk_exactly_one_attribute_value
        CHECK (
            (CASE WHEN value_text IS NOT NULL THEN 1 ELSE 0 END) +
            (CASE WHEN value_number IS NOT NULL THEN 1 ELSE 0 END) +
            (CASE WHEN value_boolean IS NOT NULL THEN 1 ELSE 0 END) = 1
        )
);


CREATE INDEX idx_product_attributes_category_id
ON product_attributes(category_id);

CREATE INDEX idx_attribute_values_product_id
ON product_attribute_values(product_id);

CREATE INDEX idx_attribute_values_attribute_id
ON product_attribute_values(attribute_id);

CREATE INDEX idx_attribute_values_number
ON product_attribute_values(attribute_id, value_number);