require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const pool = require('./pool');

async function run() {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    console.log('[migrate] Applying schema...');
    await pool.query(schema);

    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const existing = await pool.query('SELECT id FROM app_users WHERE username = $1', [adminUsername]);

    if (existing.rowCount === 0) {
        const password = process.env.ADMIN_PASSWORD || 'ChangeMe@123';
        const hash = await bcrypt.hash(password, 10);
        await pool.query(
            `INSERT INTO app_users (username, password_hash, full_name, role)
             VALUES ($1, $2, $3, 'admin')`,
            [adminUsername, hash, process.env.ADMIN_NAME || 'Administrator']
        );
        console.log(`[migrate] Admin user created -> username: ${adminUsername} (password set from .env, please change after first login)`);
    } else {
        console.log('[migrate] Admin user already exists, skipping seed.');
    }

    console.log('[migrate] Done.');
    await pool.end();
}

run().catch((err) => {
    console.error('[migrate] Failed:', err);
    process.exit(1);
});
