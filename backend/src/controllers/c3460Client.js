/**
 * C3-460 Direct TCP Client
 * -------------------------
 * Ye module tab kaam aata hai jab backend server C3-460 panel ke SAME LAN
 * (ya VPN) mein ho aur seedha panel ke IP:4370 par TCP connect kar sake.
 *
 * NOTE: C3 series panels (C3-100/200/400/460) ka binary command protocol
 * har firmware version mein thoda different ho sakta hai. Neeche diya gaya
 * frame format industry-standard C3 protocol structure follow karta hai
 * (header + command + checksum), lekin exact command codes aapke panel ki
 * SDK docs / already-working dwaar-server code se cross-check kar lena
 * zaroori hai before production use. Jahan aapne pehle Wiegand troubleshooting
 * ke time C3-460 se connect kiya tha, wahi command set yahan plug kiya ja sakta hai.
 */

const net = require('net');

const HEADER = 0x5a5a; // sync bytes used by C3 protocol frames

// Known command codes (verify against your panel/SDK before relying on them)
const CMD = {
    CONNECT: 2000,
    DISCONNECT: 2001,
    CONTROL_DOOR: 2002, // open a specific door channel remotely
    GET_RT_LOG: 2008, // pull realtime event log
    GET_STATUS: 2009
};

function buildFrame(commandId, sessionId, sequenceId, data = Buffer.alloc(0)) {
    const body = Buffer.alloc(8 + data.length);
    body.writeUInt16LE(commandId, 0);
    body.writeUInt16LE(0, 2); // checksum placeholder, computed below
    body.writeUInt16LE(sessionId, 4);
    body.writeUInt16LE(sequenceId, 6);
    data.copy(body, 8);

    const checksum = calcChecksum(body);
    body.writeUInt16LE(checksum, 2);

    const frame = Buffer.alloc(body.length + 8);
    frame.writeUInt8(0x50, 0);
    frame.writeUInt8(0x50, 1);
    frame.writeUInt8(0x82, 2);
    frame.writeUInt8(0x7d, 3);
    frame.writeUInt32LE(body.length, 4);
    body.copy(frame, 8);
    return frame;
}

function calcChecksum(buf) {
    let sum = 0;
    for (let i = 0; i < buf.length; i += 2) {
        const word = i + 1 < buf.length ? buf.readUInt16LE(i) : buf[i];
        sum = (sum + word) & 0xffff;
    }
    return (~sum) & 0xffff;
}

/**
 * Opens a TCP connection to a C3-460 panel, sends a command, waits for a
 * single response frame, then closes the connection.
 */
function sendCommand({ ip, port = 4370, commandId, data = Buffer.alloc(0), timeoutMs = 5000 }) {
    return new Promise((resolve, reject) => {
        const socket = new net.Socket();
        let settled = false;

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                socket.destroy();
                reject(new Error(`C3-460 (${ip}:${port}) timeout - controller LAN se reachable nahi hai`));
            }
        }, timeoutMs);

        socket.connect(port, ip, () => {
            const frame = buildFrame(commandId, 0, 0, data);
            socket.write(frame);
        });

        socket.once('data', (chunk) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            socket.end();
            resolve(chunk);
        });

        socket.on('error', (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(err);
        });
    });
}

/** Remote unlock a door channel (1-4) for a few seconds */
async function openDoor(controller, channelNo, durationSec = 5) {
    const data = Buffer.from([channelNo, durationSec]);
    return sendCommand({
        ip: controller.ip_address,
        port: controller.port,
        commandId: CMD.CONTROL_DOOR,
        data
    });
}

/** Ping / health check a controller */
async function checkStatus(controller) {
    try {
        await sendCommand({
            ip: controller.ip_address,
            port: controller.port,
            commandId: CMD.GET_STATUS,
            timeoutMs: 3000
        });
        return true;
    } catch (err) {
        return false;
    }
}

module.exports = { openDoor, checkStatus, CMD };
