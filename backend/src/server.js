require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { WebSocketServer } = require('ws');

const authRoutes = require('./routes/auth');
const controllerRoutes = require('./routes/controllers');
const doorRoutes = require('./routes/doors');
const eventRoutes = require('./routes/events');
const personRoutes = require('./routes/persons');
const deviceRoutes = require('./routes/device');

const app = express();
const server = http.createServer(app);

// ---- Security & basics ----
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('tiny'));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: { error: 'Bahut zyada login attempts, thodi der baad try karein' } });
app.use('/api/auth/login', loginLimiter);

// ---- API routes ----
app.use('/api/auth', authRoutes);
app.use('/api/controllers', controllerRoutes);
app.use('/api/doors', doorRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/persons', personRoutes);

// ---- C3-460 device push endpoints (ADMS/iClock style) ----
app.use('/iclock', deviceRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ---- Serve frontend (single deployable service) ----
const frontendPath = path.join(__dirname, '..', '..', 'frontend');
app.use(express.static(frontendPath));
app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/iclock')) return next();
    res.sendFile(path.join(frontendPath, 'index.html'));
});

// ---- WebSocket for live dashboard updates ----
const wss = new WebSocketServer({ server, path: '/ws' });
function broadcast(payload) {
    const msg = JSON.stringify(payload);
    wss.clients.forEach((client) => {
        if (client.readyState === 1) client.send(msg);
    });
}
wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'connected', message: 'Live updates connected' }));
});

// Poll DB every 4s for new events and push to connected dashboards
const pool = require('./db/pool');
let lastEventId = 0;
setInterval(async () => {
    try {
        const result = await pool.query(
            `SELECT e.*, d.name AS door_name FROM access_events e
             LEFT JOIN doors d ON d.id = e.door_id
             WHERE e.id > $1 ORDER BY e.id ASC LIMIT 50`,
            [lastEventId]
        );
        if (result.rows.length > 0) {
            lastEventId = result.rows[result.rows.length - 1].id;
            result.rows.forEach((row) => broadcast({ type: 'access_event', data: row }));
        }
    } catch (err) {
        // DB not ready yet on first boot, ignore
    }
}, 4000);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
    console.log(`[server] Access Vault running on port ${PORT}`);
});
