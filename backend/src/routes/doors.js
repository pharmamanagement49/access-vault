const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const c3460 = require('../controllers/c3460Client');
const deviceRoutes = require('./device');

// List doors (with controller info)
router.get('/', requireAuth, async (req, res) => {
    const result = await pool.query(`
        SELECT d.*, c.name AS controller_name, c.ip_address, c.serial_number, c.status AS controller_status
        FROM doors d JOIN controllers c ON c.id = d.controller_id
        ORDER BY d.id
    `);
    res.json(result.rows);
});

// Add a door channel on a controller
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
    const { controller_id, channel_no, name, location, unlock_duration_sec } = req.body;
    if (!controller_id || !channel_no || !name) {
        return res.status(400).json({ error: 'controller_id, channel_no aur name zaroori hai' });
    }
    if (channel_no < 1 || channel_no > 4) {
        return res.status(400).json({ error: 'C3-460 mein channel 1 se 4 tak hi hote hain' });
    }
    try {
        const result = await pool.query(
            `INSERT INTO doors (controller_id, channel_no, name, location, unlock_duration_sec)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [controller_id, channel_no, name, location || null, unlock_duration_sec || 5]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(409).json({ error: 'Is controller par ye channel already use ho raha hai' });
        console.error('[doors/create]', err);
        res.status(500).json({ error: 'Server error' });
    }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await pool.query('DELETE FROM doors WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// Remote open a door
router.post('/:id/open', requireAuth, requireRole('admin', 'operator'), async (req, res) => {
    const result = await pool.query(
        `SELECT d.*, c.ip_address, c.port, c.serial_number FROM doors d
         JOIN controllers c ON c.id = d.controller_id WHERE d.id = $1`,
        [req.params.id]
    );
    const door = result.rows[0];
    if (!door) return res.status(404).json({ error: 'Door nahi mila' });

    const mode = req.body.mode || 'auto'; // 'lan' | 'adms' | 'auto'

    try {
        if (mode === 'lan' || mode === 'auto') {
            try {
                await c3460.openDoor(door, door.channel_no, door.unlock_duration_sec);
            } catch (lanErr) {
                if (mode === 'lan') throw lanErr;
                // fallback to ADMS command queue for cloud-hosted setups
                deviceRoutes.queueCommand(door.serial_number, `C:1:AC UNLOCK ${door.channel_no}`);
            }
        } else {
            deviceRoutes.queueCommand(door.serial_number, `C:1:AC UNLOCK ${door.channel_no}`);
        }

        await pool.query(
            `INSERT INTO access_events (controller_id, door_id, event_type) VALUES ($1, $2, 'remote_open')`,
            [door.controller_id, door.id]
        );
        await pool.query(
            `INSERT INTO audit_log (user_id, action, details) VALUES ($1, 'remote_open_door', $2)`,
            [req.user.id, `Door #${door.id} (${door.name}) remotely opened`]
        );

        res.json({ success: true, message: `${door.name} unlock command bheja gaya` });
    } catch (err) {
        console.error('[doors/open]', err);
        res.status(502).json({ error: 'Controller tak command nahi pahunch paya: ' + err.message });
    }
});

module.exports = router;
