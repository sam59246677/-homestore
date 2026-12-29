
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// Public health check
router.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'HomeStore API is running',
    });
});

// Development-only database test
if (process.env.NODE_ENV !== 'production') {
    router.get('/db-test', async (req, res) => {
        try {
            const result = await pool.query('SELECT NOW()');

            res.status(200).json({
                success: true,
                message: 'Database connection successful',
                time: result.rows[0].now,
            });
        } catch (error) {
            console.error('Database connection error:', error.message);

            res.status(500).json({
                success: false,
                message: 'Database connection failed',
            });
        }
    });

    // Development-only session test
    router.get('/session-test', (req, res) => {
        req.session.testValue = (req.session.testValue || 0) + 1;

        res.status(200).json({
            success: true,
            message: 'Session is working',
            testValue: req.session.testValue,
        });
    });
}

module.exports = router;
