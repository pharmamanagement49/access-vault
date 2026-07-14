/**
 * ADMS / iClock style push endpoints
 * ------------------------------------
 * Bahut se eSSL/ZKTeco C3 panels (jab "Cloud Server" / "ADMS" mode enable
 * hota hai, jaisa ZKBioSecurity use karta hai) khud OUTBOUND HTTP request
 * bhejte hain server ko. Ye approach cloud hosting ke liye best hai kyunki
 * factory ke firewall mein koi INBOUND port kholne ki zaroorat nahi -
 * panel khud internet par bahar call karta hai.
 *
 * IMPORTANT: Command strings (jaise remote-unlock ka exact syntax) firmware
 * ke hisaab se vary karte hain. Neeche jo bheja ja raha hai wo standard
 * ADMS convention hai - agar aapke panel ne pehle se koi specific string
 * accept ki thi (dwaar-server troubleshooting session mein), wahi format
 * yahan COMMAND_TEMPLATES mein daal dein.
 */

const express = require('express');
const router = express.Router();
const pool = require('../db/pool');

// Simple in-memory command queue per controller serial number.
// Production mein isko DB table mein persist karna better hoga.
const pendingCommands = new Map(); // SN -> [ "C:1:AC UNLOCK 1", ... ]

function queueCommand(serialNumber, commandStr) {
    const list = pendingCommands.get(serialNumber) || [];
    list.push(commandStr);
    pendingCommands.set(serialNumber, list);
}

// 1) Device handshake / heartbeat
router.get('/cdata', async (req, res) => {
    const sn = req.query.SN;
    if (!sn) return res.status(400).send('SN missing');

    await pool.query(
        `UPDATE controllers SET status = 'online', last_seen = now() WHERE serial_number = $1`,
        [sn]
    ).catch(() => {});

    // Basic ADMS handshake reply
    res.type('text/plain').send(
        `GET OPTION FROM: ${sn}\nStamp=9999\nOpStamp=9999\nErrorDelay=30\nDelay=10\nTransTimes=00:00;14:05\nTransInterval=1\nTransFlag=1111000000\nRealtime=1\nEncrypt=0`
    );
});

// 2) Device pushes event/log data (swipes, alarms, door status)
router.post('/cdata', express.text({ type: '*/*', limit: '2mb' }), async (req, res) => {
    const sn = req.query.SN;
    const table = req.query.table; // OPERLOG | ATTLOG | etc
    const body = req.body || '';

    try {
        const controllerRes = await pool.query('SELECT id FROM controllers WHERE serial_number = $1', [sn]);
        const controllerId = controllerRes.rows[0]?.id || null;

        const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
            const fields = line.split('\t');
            // Typical OPERLOG line: cardNo, timestamp, eventCode, doorNo, ...
            // Exact column order should be verified against real captured traffic.
            const [cardNo, timestamp, eventCode, doorNoRaw] = fields;
            const doorNo = parseInt(doorNoRaw, 10) || null;

            let doorId = null;
            if (controllerId && doorNo) {
                const doorRes = await pool.query(
                    'SELECT id FROM doors WHERE controller_id = $1 AND channel_no = $2',
                    [controllerId, doorNo]
                );
                doorId = doorRes.rows[0]?.id || null;
            }

            let personId = null;
            if (cardNo) {
                const personRes = await pool.query('SELECT id FROM access_persons WHERE card_number = $1', [cardNo]);
                personId = personRes.rows[0]?.id || null;
            }

            await pool.query(
                `INSERT INTO access_events (controller_id, door_id, person_id, event_type, raw_code, occurred_at)
                 VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, now()))`,
                [controllerId, doorId, personId, mapEventType(eventCode), eventCode || null, timestamp || null]
            );
        }

        res.type('text/plain').send('OK');
    } catch (err) {
        console.error('[device/cdata] parse error:', err);
        res.type('text/plain').send('OK'); // ADMS devices usually don't retry well on errors, ack anyway
    }
});

// 3) Device polls for pending commands (e.g. remote door open queued from dashboard)
router.get('/getrequest', (req, res) => {
    const sn = req.query.SN;
    const queue = pendingCommands.get(sn) || [];
    if (queue.length === 0) {
        return res.type('text/plain').send('OK');
    }
    const cmd = queue.shift();
    pendingCommands.set(sn, queue);
    res.type('text/plain').send(cmd);
});

// 4) Device reports back command execution result
router.post('/devicecmd', express.text({ type: '*/*' }), (req, res) => {
    console.log(`[device/devicecmd] SN=${req.query.SN} result=${req.body}`);
    res.type('text/plain').send('OK');
});

function mapEventType(code) {
    const map = {
        0: 'swipe_granted',
        1: 'swipe_denied',
        5: 'door_alarm',
        6: 'forced_open',
        204: 'remote_open',
        220: 'door_left_open'
    };
    return map[Number(code)] || 'unknown';
}

// Exposed so routes/doors.js can queue a remote-unlock command
router.queueCommand = queueCommand;

module.exports = router;
