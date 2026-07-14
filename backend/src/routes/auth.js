const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const router = express.Router();
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Username aur password dono chahiye' });
    }

    try {
        const result = await pool.query(
            'SELECT * FROM app_users WHERE username = $1 AND is_active = TRUE',
            [username]
        );
        const user = result.rows[0];
        if (!user) return res.status(401).json({ error: 'Galat username ya password' });

        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) return res.status(401).json({ error: 'Galat username ya password' });

        const token = jwt.sign(
            { id: user.id, username: user.username, role: user.role, name: user.full_name },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
        );

        res.json({
            token,
            user: { id: user.id, username: user.username, role: user.role, name: user.full_name }
        });
    } catch (err) {
        console.error('[auth/login]', err);
        res.status(500).json({ error: 'Server error, dobara try karein' });
    }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
});

// POST /api/auth/change-password
router.post('/change-password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
        return res.status(400).json({ error: 'Naya password kam se kam 6 characters ka hona chahiye' });
    }
    const result = await pool.query('SELECT * FROM app_users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];
    const match = await bcrypt.compare(currentPassword, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Current password galat hai' });

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE app_users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    res.json({ success: true });
});

// POST /api/auth/users - admin creates new dashboard users
router.post('/users', requireAuth, requireRole('admin'), async (req, res) => {
    const { username, password, full_name, role } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username/password required' });

    const hash = await bcrypt.hash(password, 10);
    try {
        const result = await pool.query(
            `INSERT INTO app_users (username, password_hash, full_name, role)
             VALUES ($1, $2, $3, $4) RETURNING id, username, full_name, role`,
            [username, hash, full_name || null, role || 'operator']
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(409).json({ error: 'Ye username pehle se hai' });
        console.error('[auth/users]', err);
        res.status(500).json({ error: 'Server error' });
    }
});

router.get('/users', requireAuth, requireRole('admin'), async (req, res) => {
    const result = await pool.query('SELECT id, username, full_name, role, is_active, created_at FROM app_users ORDER BY id');
    res.json(result.rows);
});

module.exports = router;
