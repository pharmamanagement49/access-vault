const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { requireAuth } = require('../middleware/auth');

// Recent events (with filters)
router.get('/', requireAuth, async (req, res) => {
    const { door_id, limit = 100 } = req.query;
    const params = [];
    let where = '';
    if (door_id) {
        params.push(door_id);
        where = `WHERE e.door_id = $${params.length}`;
    }
    params.push(Math.min(Number(limit) || 100, 500));

    const result = await pool.query(
        `SELECT e.*, d.name AS door_name, p.full_name AS person_name
         FROM access_events e
         LEFT JOIN doors d ON d.id = e.door_id
         LEFT JOIN access_persons p ON p.id = e.person_id
         ${where}
         ORDER BY e.occurred_at DESC
         LIMIT $${params.length}`,
        params
    );
    res.json(result.rows);
});

module.exports = router;
