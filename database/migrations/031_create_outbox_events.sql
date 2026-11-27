
-- Migration 031: Create outbox_events table

CREATE TABLE outbox_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_key VARCHAR(255) NOT NULL UNIQUE,

    event_type VARCHAR(100) NOT NULL,

    aggregate_type VARCHAR(100) NOT NULL,

    aggregate_id BIGINT NOT NULL,

    payload JSONB NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'pending',

    attempts INTEGER NOT NULL DEFAULT 0,

    max_attempts INTEGER NOT NULL DEFAULT 10,

    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    locked_by VARCHAR(255),

    locked_until TIMESTAMPTZ,

    last_error TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    processed_at TIMESTAMPTZ,

    CONSTRAINT chk_outbox_status
        CHECK (
            status IN (
                'pending',
                'processing',
                'processed',
                'dead'
            )
        ),

    CONSTRAINT chk_outbox_attempts
        CHECK (attempts >= 0),

    CONSTRAINT chk_outbox_max_attempts
        CHECK (max_attempts > 0),

    CONSTRAINT chk_outbox_processed_at
        CHECK (
            (status = 'processed' AND processed_at IS NOT NULL)
            OR
            (status <> 'processed' AND processed_at IS NULL)
        ),

    CONSTRAINT chk_outbox_lock
        CHECK (
            (
                status = 'processing'
                AND locked_by IS NOT NULL
                AND locked_until IS NOT NULL
            )
            OR
            (
                status <> 'processing'
                AND locked_by IS NULL
                AND locked_until IS NULL
            )
        )
);

-- Index for finding events ready to process
CREATE INDEX idx_outbox_pending
ON outbox_events (available_at, id)
WHERE status = 'pending';

-- Index for finding expired processing locks
CREATE INDEX idx_outbox_processing_lock
ON outbox_events (locked_until)
WHERE status = 'processing';

-- Index for searching events by aggregate
CREATE INDEX idx_outbox_aggregate
ON outbox_events (aggregate_type, aggregate_id);
