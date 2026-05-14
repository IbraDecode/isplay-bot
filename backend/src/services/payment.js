const axios = require('axios');
const config = require('../config');
const { getDb } = require('../database');

class PaymentService {
  constructor() {
    this.http = axios.create({
      baseURL: config.mustika.baseUrl,
      timeout: 30000,
      headers: {
        'X-Api-Key': config.mustika.apiKey,
      },
    });
  }

  async createQris(amount, productName = 'VIP ISPLAY', customerName = 'User') {
    const { data } = await this.http.post('/api/createpay', {
      amount,
      product_name: productName,
      customer_name: customerName,
    });
    return data;
  }

  async createVa(amount, bankCode, name) {
    const { data } = await this.http.post('/create/va', {
      amount,
      bank_code: bankCode,
      name,
    });
    return data;
  }

  async createEmoney(amount, productCode, phone) {
    const { data } = await this.http.post('/create/emoney', {
      amount,
      product_code: productCode,
      phone,
    });
    return data;
  }

  async createRetail(amount, outlet, name) {
    const { data } = await this.http.post('/create/retail', {
      amount,
      retail_outlet: outlet,
      name,
    });
    return data;
  }

  async checkOrder(refNo) {
    try {
      const { data } = await this.http.get(`/api/check-order/${refNo}`);
      return data;
    } catch (err) {
      if (err.response?.status === 404) return { status: 'pending', ref_no: refNo };
      throw err;
    }
  }

  async createPaymentLink(title, amount, methods = 'QRIS') {
    const { data } = await this.http.post('/api/payment-links/create', {
      title,
      amount,
      methods,
    }, {
      headers: { 'Content-Type': 'application/json' },
    });
    return data;
  }

  async createInvoice(userId, packageType, method) {
    const vipService = require('./vip');
    const pkg = vipService.getPackages().find(p => p.id === packageType);
    if (!pkg) throw new Error('Invalid package');

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) throw new Error('User not found');

    let paymentResult;
    switch (method) {
      case 'qris':
        paymentResult = await this.createQris(pkg.price, `${pkg.label} - ISPLAY VIP`, user.first_name);
        break;
      case 'dana':
      case 'shopeepay':
      case 'ovo':
        paymentResult = await this.createEmoney(pkg.price, `PAY${method.toUpperCase()}`, user.phone || '081234567890');
        break;
      case 'bca':
      case 'bni':
      case 'bri':
      case 'mandiri':
        paymentResult = await this.createVa(pkg.price, method.toUpperCase(), user.first_name || 'User');
        break;
      default:
        paymentResult = await this.createQris(pkg.price, `${pkg.label} - ISPLAY VIP`, user.first_name);
    }

    const refNo = paymentResult.ref_no;
    const now = new Date();
    const expiredAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const paymentData = {
      userId,
      refNo,
      amount: pkg.price,
      method,
      status: 'pending',
      packageType,
      durationDays: pkg.days,
      paymentResult,
    };

    db.prepare(`
      INSERT INTO payments (user_id, ref_no, amount, method, status, package_type, duration_days, customer_name, payment_data, expired_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)
    `).run(userId, refNo, pkg.price, method, packageType, pkg.days, user.first_name, JSON.stringify(paymentResult), expiredAt.toISOString());

    db.prepare(`
      INSERT INTO payment_logs (ref_no, event, payload)
      VALUES (?, 'invoice_created', ?)
    `).run(refNo, JSON.stringify({ method, packageType }));

    return {
      refNo,
      amount: pkg.price,
      method,
      paymentResult,
      expiredAt,
    };
  }

  async handleCallback(payload) {
    const db = getDb();
    const refNo = payload.ref_no;

    const payment = db.prepare('SELECT * FROM payments WHERE ref_no = ?').get(refNo);
    if (!payment) {
      db.prepare('INSERT INTO payment_logs (ref_no, event, payload) VALUES (?, ?, ?)')
        .run(refNo, 'callback_unknown', JSON.stringify(payload));
      return { status: 'ignored', reason: 'Unknown payment' };
    }

    db.prepare('INSERT INTO payment_logs (ref_no, event, payload) VALUES (?, ?, ?)')
      .run(refNo, 'callback_received', JSON.stringify(payload));

    if (payment.status === 'paid') {
      return { status: 'already_paid' };
    }

    if (payload.status === 'PAID' || payload.status === 'success') {
      const vipService = require('./vip');
      const vipId = vipService.activateVip(
        payment.user_id,
        payment.package_type,
        payment.duration_days,
        'payment'
      );

      db.prepare(`
        UPDATE payments SET status = 'paid', paid_at = CURRENT_TIMESTAMP, vip_subscription_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE ref_no = ?
      `).run(vipId, refNo);

      db.prepare('INSERT INTO payment_logs (ref_no, event, payload) VALUES (?, ?, ?)')
        .run(refNo, 'vip_activated', JSON.stringify({ vipId }));

      return { status: 'success', vipId };
    }

    if (payload.status === 'FAILED' || payload.status === 'expired') {
      db.prepare("UPDATE payments SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE ref_no = ?")
        .run(refNo);
      return { status: 'failed' };
    }

    return { status: 'pending' };
  }

  async checkPendingPayments() {
    const db = getDb();
    const pending = db.prepare(`
      SELECT * FROM payments WHERE status = 'pending' AND expired_at > datetime('now')
    `).all();

    const results = [];
    for (const payment of pending) {
      try {
        const status = await this.checkOrder(payment.ref_no);
        if (status.status === 'PAID' || status.status === 'success') {
          await this.handleCallback({
            ref_no: payment.ref_no,
            status: 'PAID',
            amount: payment.amount,
          });
          results.push({ refNo: payment.ref_no, status: 'paid' });
        }
      } catch (e) {
        results.push({ refNo: payment.ref_no, status: 'error', error: e.message });
      }
    }
    return results;
  }

  getPaymentHistory(userId) {
    const db = getDb();
    return db.prepare(`
      SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50
    `).all(userId);
  }

  getPaymentByRef(refNo) {
    const db = getDb();
    return db.prepare('SELECT * FROM payments WHERE ref_no = ?').get(refNo);
  }
}

module.exports = new PaymentService();
