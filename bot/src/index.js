const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const config = require('./config');

const bot = new TelegramBot(config.botToken, { polling: true });
const api = axios.create({ baseURL: config.apiBaseUrl, timeout: 15000 });

function apiAuth(initData) {
  return { headers: { Authorization: `Bearer ${initData}` } };
}

bot.onText(/\/start(?:\s+(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const startParam = match?.[1] || '';
  const user = msg.from;

  try {
    const { data } = await api.post('/api/auth/telegram', {
      initData: `user=${JSON.stringify({
        id: user.id,
        username: user.username,
        first_name: user.first_name,
        last_name: user.last_name,
        language_code: user.language_code,
      })}&hash=${startParam ? `start_param=${startParam}&` : ''}auth_date=${Math.floor(Date.now()/1000)}`,
      start_param: startParam,
    });

    const token = data.data.token;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '\u{1F3AC} Buka ISPLAY', web_app: { url: `${config.webAppUrl}?token=${token}` } },
        ],
        [
          { text: '\u{1F4B0} VIP Premium', callback_data: 'vip_packages' },
          { text: '\u{1F464} Profil', callback_data: 'profile' },
        ],
        [
          { text: '\u{1F50D} Cari Drama', switch_inline_query_current_chat: '' },
          { text: '\u{1F4F1} Referral', callback_data: 'referral' },
        ],
      ],
    };

    const vipStatus = data.data.vip ? `\u{2705} VIP Aktif - ${data.data.vip.packageType}` : '\u{274C} Belum VIP';

    await bot.sendMessage(chatId,
      `\u{1F44B} Halo ${user.first_name}! Selamat datang di ISPLAY!\n\n` +
      `\u{1F3AC} Nonton ribuan short drama premium\n` +
      `\u{2728} DramaBox, ReelShort, ShortMax, & 20+ provider lainnya\n` +
      `${vipStatus}\n\n` +
      `\u{1F447} Yuk, pilih menu di bawah:`,
      { reply_markup: keyboard, parse_mode: 'Markdown' }
    );
  } catch (err) {
    await bot.sendMessage(chatId, `\u{26A0}\u{FE0F} Gagal register: ${err.message}. Coba lagi nanti.`);
  }
});

bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const msgId = query.message.message_id;
  const data = query.data;

  await bot.answerCallbackQuery(query.id);

  switch (data) {
    case 'profile':
      await showProfile(chatId, msgId, query.from);
      break;
    case 'vip_packages':
      await showVipPackages(chatId, msgId);
      break;
    case 'vip_monthly':
    case 'vip_quarterly':
    case 'vip_semiannual':
    case 'vip_yearly':
      await showPaymentMethods(chatId, msgId, data.replace('vip_', ''));
      break;
    case 'payment_qris':
    case 'payment_dana':
    case 'payment_shopeepay':
    case 'payment_ovo':
    case 'payment_bca':
    case 'payment_bni':
    case 'payment_bri':
    case 'payment_mandiri':
      await processPayment(chatId, msgId, data.replace('payment_', ''), query.from);
      break;
    case 'check_vip':
      await checkVipStatus(chatId, msgId, query.from);
      break;
    case 'referral':
      await showReferral(chatId, msgId, query.from);
      break;
    case 'main_menu':
      await showMainMenu(chatId, msgId, query.from);
      break;
    default:
      if (data.startsWith('vip_status_')) {
        await checkVipStatus(chatId, msgId, query.from);
      }
  }
});

async function showProfile(chatId, msgId, user) {
  try {
    const { data } = await api.post('/api/auth/telegram', {
      initData: `user=${JSON.stringify({ id: user.id, username: user.username, first_name: user.first_name })}&auth_date=${Math.floor(Date.now()/1000)}`,
    });

    const vip = data.data.vip;
    const daysLeft = vip ? Math.ceil((new Date(vip.expiredAt) - new Date()) / 86400000) : 0;

    const text =
      `\u{1F464} *Profil Saya*\n\n` +
      `ID: \`${user.id}\`\n` +
      `Nama: ${user.first_name || '-'}\n` +
      `Username: @${user.username || '-'}\n` +
      `Kode Referral: \`${data.data.user.referralCode}\`\n\n` +
      `\u{1F451} *Status VIP:* ${vip ? `\u{2705} Aktif (${daysLeft} hari lagi)` : '\u{274C} Belum VIP'}`;

    const keyboard = {
      inline_keyboard: [
        [{ text: vip ? '\u{1F4B0} Perpanjang VIP' : '\u{1F4B0} Beli VIP', callback_data: 'vip_packages' }],
        [{ text: '\u{1F504} Cek Status VIP', callback_data: 'check_vip' }],
        [{ text: '\u{1F519} Kembali', callback_data: 'main_menu' }],
      ],
    };

    await bot.editMessageText(text, { chat_id: chatId, message_id: msgId, reply_markup: keyboard, parse_mode: 'Markdown' });
  } catch (err) {
    await bot.editMessageText(`\u{26A0}\u{FE0F} Error: ${err.message}`, { chat_id: chatId, message_id: msgId });
  }
}

async function showVipPackages(chatId, msgId) {
  const packages = [
    { id: 'monthly', label: '1 Bulan', price: 'Rp25.000', badge: '\u{1F525}' },
    { id: 'quarterly', label: '3 Bulan', price: 'Rp65.000', badge: '\u{2728}', save: 'Hemat 13%' },
    { id: 'semiannual', label: '6 Bulan', price: 'Rp120.000', badge: '\u{1F31F}', save: 'Hemat 20%' },
    { id: 'yearly', label: '1 Tahun', price: 'Rp200.000', badge: '\u{1F3C6}', save: 'Hemat 33%' },
  ];

  const text =
    `\u{1F4B0} *VIP ISPLAY Premium*\n\n` +
    `\u{2728} Nikmati semua drama premium tanpa batas!\n` +
    `\u{1F3AC} 23+ Provider drama source\n` +
    `\u{1F6A8} Tanpa iklan\n` +
    `\u{1F525} Kualitas HD\n\n` +
    `Pilih paket VIP:\n`;

  const keyboard = {
    inline_keyboard: packages.map(p => [{
      text: `${p.badge} ${p.label} - ${p.price} ${p.save ? '\u{1F4A5}' + p.save : ''}`,
      callback_data: `vip_${p.id}`,
    }]).concat([
      [{ text: '\u{1F519} Kembali', callback_data: 'main_menu' }],
    ]),
  };

  await bot.editMessageText(text, { chat_id: chatId, message_id: msgId, reply_markup: keyboard, parse_mode: 'Markdown' });
}

async function showPaymentMethods(chatId, msgId, packageType) {
  const labels = {
    monthly: '1 Bulan - Rp25.000',
    quarterly: '3 Bulan - Rp65.000',
    semiannual: '6 Bulan - Rp120.000',
    yearly: '1 Tahun - Rp200.000',
  };

  const text =
    `\u{1F4B0} *Pembayaran VIP*\n\n` +
    `Paket: *${labels[packageType]}*\n\n` +
    `\u{1F447} Pilih metode pembayaran:`;

  const keyboard = {
    inline_keyboard: [
      [{ text: '\u{1F539} QRIS (Semua Wallet)', callback_data: `payment_qris_${packageType}` }],
      [{ text: '\u{1F4B5} DANA', callback_data: `payment_dana_${packageType}` }],
      [{ text: '\u{1F4B2} ShopeePay', callback_data: `payment_shopeepay_${packageType}` }],
      [{ text: '\u{1F4B3} OVO', callback_data: `payment_ovo_${packageType}` }],
      [{ text: '\u{1F519} Kembali', callback_data: 'vip_packages' }],
    ],
  };

  await bot.editMessageText(text, { chat_id: chatId, message_id: msgId, reply_markup: keyboard, parse_mode: 'Markdown' });
}

bot.on('callback_query', async (query) => {
  const data = query.data;
  if (data.startsWith('payment_')) {
    const chatId = query.message.chat.id;
    const msgId = query.message.message_id;
    const parts = data.split('_');
    const method = parts[1];
    const packageType = parts.slice(2).join('_');

    await bot.answerCallbackQuery(query.id);
    await processPayment(chatId, msgId, method, query.from, packageType);
  }
});

async function processPayment(chatId, msgId, method, user, packageType = 'monthly') {
  await bot.editMessageText(`\u{23F3} Membuat pembayaran...`, { chat_id: chatId, message_id: msgId });

  try {
    const { data: authData } = await api.post('/api/auth/telegram', {
      initData: `user=${JSON.stringify({ id: user.id, username: user.username, first_name: user.first_name })}&auth_date=${Math.floor(Date.now()/1000)}`,
    });

    const token = authData.data.token;
    const { data: payData } = await api.post('/api/payment/create', {
      packageType,
      method,
    }, { headers: { Authorization: `Bearer ${token}` } });

    const inv = payData.data;
    let paymentText = `\u{1F4B0} *Pembayaran VIP*\n\n`;
    paymentText += `Ref: \`${inv.refNo}\`\n`;
    paymentText += `Total: *Rp${inv.amount.toLocaleString()}*\n`;
    paymentText += `Metode: *${method.toUpperCase()}*\n`;
    paymentText += `Exp: ${new Date(inv.expiredAt).toLocaleString('id-ID')}\n\n`;

    const keyboard = { inline_keyboard: [] };

    if (inv.paymentResult.qr_url || inv.paymentResult.payment_link) {
      const payUrl = inv.paymentResult.payment_link || inv.paymentResult.qr_url;
      paymentText += `\u{1F4F7} Scan QR atau klik link di bawah:\n`;
      keyboard.inline_keyboard.push([{ text: '\u{1F4B0} Bayar Sekarang', url: payUrl }]);
    }

    if (inv.paymentResult.data?.virtualAccountNo) {
      paymentText += `\n\ud83c\udfe6 Virtual Account: *${inv.paymentResult.data.virtualAccountNo}*\n`;
      paymentText += `Atas Nama: ${inv.paymentResult.data.virtualAccountName || '-'}\n`;
    }

    keyboard.inline_keyboard.push(
      [{ text: '\u{1F504} Cek Status', callback_data: `check_payment_${inv.refNo}` }],
      [{ text: '\u{1F519} Kembali', callback_data: 'vip_packages' }],
    );

    await bot.editMessageText(paymentText, {
      chat_id: chatId,
      message_id: msgId,
      reply_markup: keyboard,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
    });
  } catch (err) {
    await bot.editMessageText(`\u{274C} Gagal: ${err.message}`, { chat_id: chatId, message_id: msgId });
  }
}

bot.on('callback_query', async (query) => {
  const data = query.data;
  if (data.startsWith('check_payment_')) {
    const refNo = data.replace('check_payment_', '');
    const chatId = query.message.chat.id;
    const msgId = query.message.message_id;

    await bot.answerCallbackQuery(query.id, { text: 'Memeriksa status...' });

    try {
      const { data: authData } = await api.post('/api/auth/telegram', {
        initData: `user=${JSON.stringify({ id: query.from.id })}&auth_date=${Math.floor(Date.now()/1000)}`,
      });
      const { data: payCheck } = await api.get(`/api/payment/${refNo}`, {
        headers: { Authorization: `Bearer ${authData.data.token}` },
      });

      const status = payCheck.data.status;
      if (status === 'paid') {
        await bot.editMessageText(`\u{2705} *Pembayaran Berhasil!*\n\nVIP kamu sudah aktif. Selamat menonton! \u{1F3AC}`, {
          chat_id: chatId, message_id: msgId, parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: [[{ text: '\u{1F3AC} Buka ISPLAY', web_app: { url: config.webAppUrl } }]] },
        });
      } else {
        await bot.editMessageText(`\u{23F3} Status: *${status}*\n\nSilakan selesaikan pembayaran kamu.`, {
          chat_id: chatId, message_id: msgId, parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: [[{ text: '\u{1F504} Cek Lagi', callback_data: `check_payment_${refNo}` }]] },
        });
      }
    } catch (err) {
      await bot.answerCallbackQuery(query.id, { text: `Error: ${err.message}` });
    }
  }
});

async function checkVipStatus(chatId, msgId, user) {
  try {
    const { data: authData } = await api.post('/api/auth/telegram', {
      initData: `user=${JSON.stringify({ id: user.id })}&auth_date=${Math.floor(Date.now()/1000)}`,
    });

    const token = authData.data.token;
    const { data: vipData } = await api.get('/api/vip/status', {
      headers: { Authorization: `Bearer ${token}` },
    });

    const vip = vipData.data;
    if (vip.active) {
      await bot.editMessageText(
        `\u{1F451} *Status VIP*\n\n\u{2705} Aktif\nPaket: ${vip.packageType}\nMasa berlaku: ${new Date(vip.expiredAt).toLocaleDateString('id-ID')}\nSisa: ${vip.daysLeft} hari`,
        { chat_id: chatId, message_id: msgId, parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: [[{ text: '\u{1F504} Cek Lagi', callback_data: 'check_vip' }], [{ text: '\u{1F519} Kembali', callback_data: 'main_menu' }]] } }
      );
    } else {
      await bot.editMessageText(
        '\u{274C} Kamu belum memiliki VIP aktif.\n\nYuk, beli VIP sekarang dan nikmati semua drama premium!',
        { chat_id: chatId, message_id: msgId, parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: [[{ text: '\u{1F4B0} Beli VIP', callback_data: 'vip_packages' }], [{ text: '\u{1F519} Kembali', callback_data: 'main_menu' }]] } }
      );
    }
  } catch (err) {
    await bot.editMessageText(`\u{26A0}\u{FE0F} Error: ${err.message}`, { chat_id: chatId, message_id: msgId });
  }
}

async function showReferral(chatId, msgId, user) {
  try {
    const { data: authData } = await api.post('/api/auth/telegram', {
      initData: `user=${JSON.stringify({ id: user.id, username: user.username })}&auth_date=${Math.floor(Date.now()/1000)}`,
    });

    const refCode = authData.data.user.referralCode;
    const inviteLink = `https://t.me/${config.botUsername}?start=ref_${refCode}`;

    await bot.editMessageText(
      `\u{1F4F1} *Referral Program*\n\n` +
      `Ajak teman dan dapatkan bonus!\n\n` +
      `Kode kamu: \`${refCode}\`\n\n` +
      `Link undangan:\n${inviteLink}\n\n` +
      `\u{1F381} Setiap teman yang bergabung dan membeli VIP, kamu dapat bonus!`,
      { chat_id: chatId, message_id: msgId, parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: [
          [{ text: '\u{1F4E4} Bagikan', switch_inline_query: `Dapatkan VIP gratis! Gunakan kode saya: ${refCode}` }],
          [{ text: '\u{1F519} Kembali', callback_data: 'main_menu' }],
        ] } }
    );
  } catch (err) {
    await bot.editMessageText(`\u{26A0}\u{FE0F} Error`, { chat_id: chatId, message_id: msgId });
  }
}

async function showMainMenu(chatId, msgId, user) {
  const keyboard = {
    inline_keyboard: [
      [{ text: '\u{1F3AC} Buka ISPLAY', web_app: { url: config.webAppUrl } }],
      [{ text: '\u{1F4B0} VIP Premium', callback_data: 'vip_packages' }, { text: '\u{1F464} Profil', callback_data: 'profile' }],
      [{ text: '\u{1F50D} Cari Drama', switch_inline_query_current_chat: '' }, { text: '\u{1F4F1} Referral', callback_data: 'referral' }],
    ],
  };

  await bot.editMessageText(
    `\u{1F44B} *Menu Utama ISPLAY*\n\nPilih menu di bawah untuk mulai:`,
    { chat_id: chatId, message_id: msgId, reply_markup: keyboard, parse_mode: 'Markdown' }
  );
}

bot.on('inline_query', async (query) => {
  const searchTerm = query.query || 'popular';
  try {
    const { data } = await api.get('/api/dramas/search', {
      params: { q: searchTerm, lang: 'id' },
    });

    const results = (data.data?.records || data.data?.data || []).slice(0, 10);
    const articles = results.map(r => ({
      type: 'article',
      id: r.bookId || r.id || Math.random().toString(),
      title: r.bookName || r.name || 'Drama',
      description: (r.introduction || r.summary || '').substring(0, 100),
      thumb_url: r.cover || r.coverWap || '',
      input_message_content: {
        message_text: `\u{1F3AC} *${r.bookName || r.name}*\n\n${(r.introduction || r.summary || '').substring(0, 200)}\n\n\u{1F447} Buka di ISPLAY untuk nonton:`,
        parse_mode: 'Markdown',
        link_preview_options: { url: r.cover || r.coverWap, prefer_large_media: true },
      },
      reply_markup: {
        inline_keyboard: [[{ text: '\u{25B6}\u{FE0F} Tonton di ISPLAY', web_app: { url: `${config.webAppUrl}/drama/${r.bookId || r.id}` } }]],
      },
    }));

    await bot.answerInlineQuery(query.id, articles, { cache_time: 300 });
  } catch (err) {
    await bot.answerInlineQuery(query.id, [], { cache_time: 60 });
  }
});

bot.on('message', async (msg) => {
  if (msg.text && !msg.text.startsWith('/')) {
    const chatId = msg.chat.id;
    await bot.sendChatAction(chatId, 'typing');

    try {
      const { data } = await api.get('/api/dramas/search', {
        params: { q: msg.text, lang: msg.from.language_code || 'id' },
      });

      const items = data.data?.records || data.data?.data || [];
      if (items.length === 0) {
        await bot.sendMessage(chatId, `\u{1F50D} Tidak ada hasil untuk "${msg.text}"\n\nCoba kata kunci lain atau buka ISPLAY untuk eksplorasi.`,
          { reply_markup: { inline_keyboard: [[{ text: '\u{1F3AC} Buka ISPLAY', web_app: { url: config.webAppUrl } }]] } }
        );
        return;
      }

      const result = items[0];
      await bot.sendMessage(chatId,
        `\u{1F3AC} *${result.bookName || result.name}*\n\n${(result.introduction || result.summary || '').substring(0, 300)}`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '\u{25B6}\u{FE0F} Tonton Sekarang', web_app: { url: `${config.webAppUrl}/drama/${result.bookId || result.id}?provider=dramabox` } }]],
          },
        }
      );
    } catch (err) {
      await bot.sendMessage(chatId, `\u{26A0}\u{FE0F} Gagal mencari. Coba lagi nanti.`);
    }
  }
});

console.log(`ISPLAY Bot started as @${config.botUsername}`);
