const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const express = require('express');

// 1. إعداد سيرفر بسيط ليبقى البوت صاحياً على الاستضافة
const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('البوت شغال بنجاح! 🤖'));
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// 2. ربط مفتاح Gemini API
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ 
    model: "gemini-2.5-flash",
    // هنا تضع شخصية البوت ومعلومات شغلك بالتفصيل:
    systemInstruction: `
    أنت مساعد خدمة عملاء ذكي ومحترف. 
    تحدث باللهجة السورية المهذبة والودودة.
    معلومات عن عملنا: [اكتب هنا تفاصيل خدماتك، أوقات الدوام، الأسعار، العنوان].
    إذا سأل الزبون عن شيء غير موجود بالمعلومات، اطلب منه الانتظار قليلاً وسيتواصل معه أحد المختصين.
    اجعل ردودك مختصرة، واضحة، ومفيدة.
    `
});

// 3. إعداد عميل الواتساب
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

// طباعة كود الـ QR في السجلات لمسحه بالموبايل
client.on('qr', (qr) => {
    console.log('امسح هذا الكود من تطبيق الواتساب (الأجهزة المرتبطة):');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('✅ تم الربط بنجاح! البوت جاهز للرد على الرسائل.');
});

// 4. استقبال الرسائل والرد عليها
client.on('message', async (msg) => {
    // تجاهل رسائل المجموعات (Groups) أو الحالات (Status)
    if (msg.from.includes('@g.us') || msg.isStatus) return;

    try {
        console.log(`رسالة جديدة من ${msg.from}: ${msg.body}`);
        
        // إظهار حالة "يكتب الآن..." للزبون
        const chat = await msg.getChat();
        await chat.sendStateTyping();

        // إرسال رسالة الزبون إلى Gemini
        const result = await model.generateContent(msg.body);
        const reply = result.response.text();

        // إرسال الرد للزبون
        await msg.reply(reply);
    } catch (error) {
        console.error('خطأ أثناء معالجة الرسالة:', error);
    }
});

client.initialize();
