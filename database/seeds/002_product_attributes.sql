
BEGIN;

INSERT INTO product_attributes (
    category_id,
    name,
    attribute_key,
    data_type,
    unit,
    is_required,
    is_filterable,
    sort_order
)
VALUES

-- Televisions (category_id: 2)
(2, 'Screen Size', 'screen_size', 'number', 'inch', TRUE, TRUE, 1),
(2, 'Resolution', 'resolution', 'text', NULL, TRUE, TRUE, 2),
(2, 'Display Technology', 'display_technology', 'text', NULL, FALSE, TRUE, 3),
(2, 'Smart TV', 'is_smart', 'boolean', NULL, FALSE, TRUE, 4),
(2, 'Refresh Rate', 'refresh_rate', 'number', 'Hz', FALSE, TRUE, 5),

-- Refrigerators (category_id: 3)
(3, 'Total Capacity', 'total_capacity', 'number', 'liter', TRUE, TRUE, 1),
(3, 'Refrigerator Type', 'refrigerator_type', 'text', NULL, TRUE, TRUE, 2),
(3, 'Number of Doors', 'number_of_doors', 'number', NULL, TRUE, TRUE, 3),
(3, 'Inverter Compressor', 'inverter_compressor', 'boolean', NULL, FALSE, TRUE, 4),

-- Washing Machines (category_id: 4)
(4, 'Washing Capacity', 'washing_capacity', 'number', 'kg', TRUE, TRUE, 1),
(4, 'Spin Speed', 'spin_speed', 'number', 'rpm', TRUE, TRUE, 2),
(4, 'Motor Type', 'motor_type', 'text', NULL, FALSE, TRUE, 3),
(4, 'Steam Function', 'steam_function', 'boolean', NULL, FALSE, TRUE, 4),

-- Air Conditioners (category_id: 5)
(5, 'Cooling Capacity', 'cooling_capacity', 'number', 'BTU', TRUE, TRUE, 1),
(5, 'Inverter Technology', 'inverter_technology', 'boolean', NULL, FALSE, TRUE, 2),
(5, 'Energy Rating', 'energy_rating', 'text', NULL, FALSE, TRUE, 3),
(5, 'Operating Mode', 'operating_mode', 'text', NULL, FALSE, TRUE, 4),

-- Vacuum Cleaners (category_id: 6)
(6, 'Suction Power', 'suction_power', 'number', 'W', FALSE, TRUE, 1),
(6, 'Vacuum Type', 'vacuum_type', 'text', NULL, TRUE, TRUE, 2),
(6, 'Bagless', 'bagless', 'boolean', NULL, FALSE, TRUE, 3),

-- Microwaves (category_id: 7)
(7, 'Capacity', 'capacity', 'number', 'liter', TRUE, TRUE, 1),
(7, 'Power', 'power', 'number', 'W', TRUE, TRUE, 2),
(7, 'Grill Function', 'grill_function', 'boolean', NULL, FALSE, TRUE, 3),

-- Dishwashers (category_id: 8)
(8, 'Place Settings', 'place_settings', 'number', NULL, TRUE, TRUE, 1),
(8, 'Number of Programs', 'number_of_programs', 'number', NULL, FALSE, TRUE, 2),
(8, 'Inverter Motor', 'inverter_motor', 'boolean', NULL, FALSE, TRUE, 3),
(8, 'Energy Rating', 'energy_rating', 'text', NULL, FALSE, TRUE, 4)

ON CONFLICT (category_id, attribute_key)
DO UPDATE SET
    name = EXCLUDED.name,
    data_type = EXCLUDED.data_type,
    unit = EXCLUDED.unit,
    is_required = EXCLUDED.is_required,
    is_filterable = EXCLUDED.is_filterable,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();

COMMIT;