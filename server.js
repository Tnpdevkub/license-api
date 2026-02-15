require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const axios = require('axios');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();

// --- Middleware ---
app.use(helmet()); // ป้องกัน HTTP Header พื้นฐาน
app.use(express.json());

// จำกัดจำนวน Request ป้องกันการยิง API (Brute force)
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 นาที
    max: 100 // จำกัด 100 request ต่อ 1 IP
});
app.use('/api/', limiter);

// --- Database Connection ---
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// --- Discord Logger Function ---
async function sendLogToDiscord(status, details) {
    if (!process.env.DISCORD_WEBHOOK_URL) return;

    const isSuccess = status === 'SUCCESS';
    const currentTime = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    
    // สร้างโครงสร้าง Dashboard แบบข้อความ
    let logMessage = "```ansi\n"; // ใช้ ansi เพื่อความสวยงามหรือ text ธรรมดาก็ได้
    logMessage += " \u001b[1;36mDASHBOARD LOGS\u001b[0m\n";
    logMessage += " ┌──  \u001b[1;37mServer Information\u001b[0m\n";
    logMessage += ` │    NAME   : \u001b[1;35m${details.server_name || "Unknown Server"}\u001b[0m\n`;
    logMessage += " └──\n\n";

    logMessage += " ┌──  \u001b[1;37mLicense Check +\u001b[0m\n";
    logMessage += ` │    RESOURCE : \u001b[1;33m${details.resource_name}\u001b[0m\n`;
    logMessage += ` │    STATUS   : ${isSuccess ? "\u001b[1;32mACTIVE" : "\u001b[1;31mDENIED"}\u001b[0m\n`;
    logMessage += ` │    USER     : \u001b[1;37m${details.discord_id || "Unknown"}\u001b[0m\n`;
    logMessage += " └──\n\n";

    logMessage += " ┌──  \u001b[1;37mTIME\u001b[0m\n";
    logMessage += ` │    LOG TIME  : \u001b[1;34m${currentTime}\u001b[0m\n`;
    logMessage += " │    TIME ZONE : \u001b[1;34mTHAILAND\u001b[0m\n";
    logMessage += " └──\n\n";

    logMessage += " ┌──  \u001b[1;37mCRAFT & CODING\u001b[0m\n";
    logMessage += " │    TEAM      : \u001b[1;36mSOFEX STUDIO | Solutions\u001b[0m\n";
    logMessage += " │    DEVELOPER : \u001b[1;36mSofex\u001b[0m\n";
    logMessage += " └──\n";
    logMessage += "```";

    try {
        await axios.post(process.env.DISCORD_WEBHOOK_URL, {
            username: "SOFEX STUDIO",
            avatar_url: "https://img5.pic.in.th/file/secure-sv1/dev.png",
            content: logMessage // ส่งเป็นข้อความแทน Embed
        });
    } catch (err) {
        console.error("Discord Webhook Error:", err.message);
    }
}

// --- API Endpoint ---
app.post('/apisofex/check-license', async (req, res) => {
    const { resource_name, server_name } = req.body;
    const authHeader = req.headers['authorization'];
    
    // 1. ดึง IP ของผู้เรียก (รองรับการผ่าน Proxy เช่น Nginx)
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const cleanIp = rawIp.replace(/^.*:/, ''); // แปลง ::ffff:1.2.3.4 -> 1.2.3.4

    // 2. ตรวจสอบ Security Token เบื้องต้น
    if (authHeader !== process.env.API_SECRET_KEY) {
        return res.status(403).json({ success: false, message: "Forbidden: Invalid API Secret" });
    }

    if (!resource_name) {
        return res.status(400).json({ success: false, message: "Missing resource name" });
    }

    try {
        // 3. ตรวจสอบในฐานข้อมูล
        const [rows] = await pool.execute(
            'SELECT * FROM server_licenses WHERE server_ip = ? AND resource_name = ? LIMIT 1',
            [cleanIp, resource_name]
        );

        if (rows.length === 0) {
            await sendLogToDiscord('FAILED', { ip: cleanIp, resource_name, server_name, message: "IP not registered for this resource" });
            return res.status(200).json({ 
                success: false, 
                message: `Your IP (${cleanIp}) is not authorized for ${resource_name}.` 
            });
        }

        const license = rows[0];

        // 4. ตรวจสอบสถานะการโดนแบน
        if (license.status === 'banned') {
            await sendLogToDiscord('FAILED', { ip: cleanIp, resource_name, server_name, message: "Server is BANNED", discord_id: license.customer_discord_id });
            return res.json({ success: false, message: "This server IP has been blacklisted." });
        }

        // 5. ผ่านการตรวจสอบ
        await sendLogToDiscord('SUCCESS', { 
            ip: cleanIp, 
            resource_name, 
            server_name, 
            message: "Authorized access", 
            discord_id: license.customer_discord_id 
        });

        return res.json({
            success: true,
            message: "License valid",
            data: {
                owner: license.customer_discord_id,
                since: license.created_at
            }
        });

    } catch (error) {
        console.error("DB Error:", error);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
});

// --- Start Server ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`
    ======================================
    FiveM License System Running
    Port: ${PORT}
    Status: Online
    ======================================
    `);
});