
-- Initial roles for HomeStore

INSERT INTO roles (name, description)
VALUES
    ('admin', 'Store administrator'),
    ('customer', 'Regular customer'),
    ('staff', 'Store employee')
ON CONFLICT (name) DO NOTHING;
