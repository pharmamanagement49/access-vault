const { Pool } = require('pg');
require('dotenv').config();

const useSSL = String(process.env.PGSSL).toLowerCase() === 'true';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: useSSL ? { rejectUnauthorized: false } : false
});

pool.on('error', (err) => {
    console.error('[db] Unexpected error on idle client', err);
});

module.exports = pool;
