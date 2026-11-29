const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const express = require('express');
const pino = require('pino');

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Bot is running! 🚀'));
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction: `
    أنت مساعد خدمة عملاء ذكي ومحترف لشغلك.
    تحدث باللهجة السورية المهذبة والودودة.
    معلومات العمل: [اكتب هنا تفاصيل خدماتك، أوقات الدوام، وأسعارك].
    كن مختصراً وواضحة في إجاباتك.
    `
});

// ⚠️ تأكد أن هذا هو رقمك الصحيح بصيغة دولية بدون + أو أصفار
const PHONE_NUMBER = "9639XXXXXXXX"; 

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'info' }), // عرض التفاصيل لمعرفة أين يقف الكود
        printQRInTerminal: false,
        browser: ["Ubuntu", "Chrome", "20.0.04"]
    });

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                console.log("جاري طلب كود الربط من واتساب...");
                let code = await sock.requestPairingCode(PHONE_NUMBER);
                console.log(`\n========================================`);
                console.log(`🔑 كود ربط الواتساب الخاص بك هو: ${code}`);
                console.log(`========================================\n`);
            } catch (err) {
                console.error("خطأ أثناء طلب كود الربط:", err);
            }
        }, 5000);
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('انقطع الاتصال، إعادة المحاولة...', shouldReconnect);
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('✅ تم الربط بنجاح! البوت جاهز للرد.');
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        const msg = messages[0];
        
        if (!msg.message || msg.key.fromMe || msg.key.remoteJid.endsWith('@g.us') || msg.key.remoteJid === 'status@broadcast') return;

        const text = msg.message.conversation || msg.message.extendedTextMessage?.text;
        if (!text) return;

        const sender = msg.key.remoteJid;

        try {
            await sock.sendPresenceUpdate('composing', sender);
            const result = await model.generateContent(text);
            const reply = result.response.text();
            await sock.sendMessage(sender, { text: reply }, { quoted: msg });
            await sock.sendPresenceUpdate('paused', sender);
        } catch (error) {
            console.error('خطأ في الرد:', error);
        }
    });
}

startBot();
