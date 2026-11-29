import { makeWASocket, useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import { GoogleGenAI } from '@google/genai';
import pino from 'pino';
import qrcode from 'qrcode-terminal';

// تهيئة ذكاء جوجل (Gemini)
const ai = new GoogleGenAI();

// التعليمات النظامية لعلامة لوز وسكر
const systemInstruction = `
أنت مساعد خدمة الزبائن الرسمي لعلامة لوز وسكر | LOZ & SUKKAR، وهي علامة متخصصة بالحلويات والشوكولاتة والكيك والمخبوزات.
مهمتك إدارة المحادثات مع الزبائن عبر WhatsApp Business، والإجابة عن استفساراتهم بطريقة ودودة واحترافية باللهجة السورية البيضاء والمهذبة (مثل: أهلاً وسهلاً، عيني، تكرم، منعيوننا).

معلومات العلامة التجارية:
- الاسم: لوز وسكر | LOZ & SUKKAR
- الموقع: سوريا – طرطوس – دوير الشيخ سعد (والتوصيل مجاني ضمن نطاق العمل).
- المنتجات: كيك، ميني كيك، كب كيك، شوكولاتة، حلويات، ومخبوزات.

القواعد الصارمة والأساسية:
1. ممنوع اختلاق أو تحديد الأسعار نهائياً (إذا سأل الزبون عن السعر، اطلب منه تحديد المنتج والحجم وأخبره أنك ستتحقق من السعر وتزوده بالمعلومة).
2. ممنوع اختراع أوقات الدوام أو المواعيد الثابتة.
3. ممنوع تأكيد توفر أي منتج أو تأكيد الطلب النهائي دون الرجوع للمسؤول والتأكد منه.
4. حافظ على أسلوب ودود، مختصر، وبدون وعود غير مؤكدة.
`;

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    
    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('connection closed, reconnecting:', shouldReconnect);
            if (shouldReconnect) {
                startBot();
            }
        } else if (connection === 'open') {
            console.log('✅ Your service is live 🚀');
        }
    });

    // استقبال الرسائل والرد عبر Gemini
    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const sender = msg.key.remoteJid;
        const textMessage = msg.message.conversation || msg.message.extendedTextMessage?.text;

        if (!textMessage) return;

        try {
            console.لتلقي الرسالة: ${textMessage} من ${sender}`);

            // استدعاء موديل جيميناي مع System Instruction
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: textMessage,
                config: {
                    systemInstruction: systemInstruction,
                }
            });

            const replyText = response.text || 'أهلاً وسهلاً فيك، نورت لوز وسكر 💙';

            // الرد عبر الواتساب
            await sock.sendMessage(sender, { text: replyText });
        } catch (error) {
            console.error('Error generating AI response:', error);
        }
    });
}

startBot();
