const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/', requireAuth, async (req, res) => {
    const result = await pool.query('SELECT * FROM access_persons ORDER BY full_name');
    res.json(result.rows);
});

router.post('/', requireAuth, requireRole('admin', 'operator'), async (req, res) => {
    const { employee_code, full_name, card_number, department } = req.body;
    if (!full_name) return res.status(400).json({ error: 'Naam zaroori hai' });
    try {
        const result = await pool.query(
            `INSERT INTO access_persons (employee_code, full_name, card_number, department)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [employee_code || null, full_name, card_number || null, department || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(409).json({ error: 'Ye employee code ya card number pehle se hai' });
        res.status(500).json({ error: 'Server error' });
    }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await pool.query('DELETE FROM access_persons WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// Grant a person access to a door
router.post('/:id/permissions', requireAuth, requireRole('admin', 'operator'), async (req, res) => {
    const { door_id, valid_from, valid_to } = req.body;
    try {
        const result = await pool.query(
            `INSERT INTO door_permissions (person_id, door_id, valid_from, valid_to)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [req.params.id, door_id, valid_from || null, valid_to || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(409).json({ error: 'Permission already granted hai' });
        res.status(500).json({ error: 'Server error' });
    }
});

router.get('/:id/permissions', requireAuth, async (req, res) => {
    const result = await pool.query(
        `SELECT dp.*, d.name AS door_name FROM door_permissions dp
         JOIN doors d ON d.id = dp.door_id WHERE dp.person_id = $1`,
        [req.params.id]
    );
    res.json(result.rows);
});

router.delete('/:personId/permissions/:doorId', requireAuth, requireRole('admin', 'operator'), async (req, res) => {
    await pool.query('DELETE FROM door_permissions WHERE person_id = $1 AND door_id = $2', [req.params.personId, req.params.doorId]);
    res.json({ success: true });
});

module.exports = router;
