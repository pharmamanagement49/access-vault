const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const c3460 = require('../controllers/c3460Client');

// List all controllers
router.get('/', requireAuth, async (req, res) => {
    const result = await pool.query('SELECT * FROM controllers ORDER BY id');
    res.json(result.rows);
});

// Add a new C3-460 controller
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
    const { name, model, ip_address, port, serial_number, comm_key, location } = req.body;
    if (!name || !ip_address) return res.status(400).json({ error: 'Name aur IP address zaroori hai' });

    try {
        const result = await pool.query(
            `INSERT INTO controllers (name, model, ip_address, port, serial_number, comm_key, location)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [name, model || 'C3-460', ip_address, port || 4370, serial_number || null, comm_key || '0', location || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(409).json({ error: 'Ye serial number pehle se registered hai' });
        console.error('[controllers/create]', err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Update a controller
router.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const { name, ip_address, port, location, comm_key } = req.body;
    const result = await pool.query(
        `UPDATE controllers SET name = COALESCE($1,name), ip_address = COALESCE($2,ip_address),
         port = COALESCE($3,port), location = COALESCE($4,location), comm_key = COALESCE($5,comm_key)
         WHERE id = $6 RETURNING *`,
        [name, ip_address, port, location, comm_key, req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Controller nahi mila' });
    res.json(result.rows[0]);
});

// Delete a controller
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await pool.query('DELETE FROM controllers WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// Health check - direct LAN ping (sirf tab kaam karega jab backend controller ke LAN mein ho)
router.post('/:id/ping', requireAuth, async (req, res) => {
    const result = await pool.query('SELECT * FROM controllers WHERE id = $1', [req.params.id]);
    const controller = result.rows[0];
    if (!controller) return res.status(404).json({ error: 'Controller nahi mila' });

    const online = await c3460.checkStatus(controller);
    await pool.query(
        `UPDATE controllers SET status = $1, last_seen = CASE WHEN $1='online' THEN now() ELSE last_seen END WHERE id = $2`,
        [online ? 'online' : 'offline', controller.id]
    );
    res.json({ online });
});

module.exports = router;
