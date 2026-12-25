const nodemailer = require('nodemailer');
const { escapeHtml } = require('./helpers');

let cachedTransporter = null;

function getTransporter() {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });
  }
  return cachedTransporter;
}

exports.sendOrderConfirmation = async (to, order) => {
  const transporter = getTransporter();
  if (!transporter || !to) return;
  const orderRef = escapeHtml(order.orderNumber || `#${order._id.toString().slice(-6).toUpperCase()}`);
  const items = order.items.map(i =>
    `<tr><td style="padding:8px;border:1px solid #e5e7eb">${escapeHtml(i.name)}</td><td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${Number(i.qty)}</td><td style="padding:8px;border:1px solid #e5e7eb;text-align:right">$${Number(i.price).toFixed(2)}</td></tr>`
  ).join('');
  await transporter.sendMail({
    from: `"ShopEase" <${process.env.EMAIL_USER}>`,
    to,
    subject: `Order Confirmed ${orderRef} — ShopEase`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111827">
        <h2 style="color:#0f172a">Thank you for your order!</h2>
        <p>Order ID: <strong>${orderRef}</strong></p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <thead><tr style="background:#f3f4f6"><th style="padding:8px;border:1px solid #e5e7eb;text-align:left">Product</th><th style="padding:8px;border:1px solid #e5e7eb">Qty</th><th style="padding:8px;border:1px solid #e5e7eb;text-align:right">Price</th></tr></thead>
          <tbody>${items}</tbody>
        </table>
        <h3 style="text-align:right">Total: $${Number(order.total).toFixed(2)}</h3>
        <p style="color:#6b7280;font-size:14px">We'll notify you as soon as your order ships.</p>
      </div>
    `
  });
};

exports.sendStatusUpdate = async (to, order) => {
  const transporter = getTransporter();
  if (!transporter || !to) return;
  const orderRef = escapeHtml(order.orderNumber || `#${order._id.toString().slice(-6).toUpperCase()}`);
  const statusLabel = escapeHtml(order.status);
  await transporter.sendMail({
    from: `"ShopEase" <${process.env.EMAIL_USER}>`,
    to,
    subject: `Order ${orderRef} — Status: ${statusLabel}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111827">
        <h2>Order Status Updated</h2>
        <p>Your order <strong>${orderRef}</strong> is now <strong>${statusLabel}</strong>.</p>
        <p>Total: $${Number(order.total).toFixed(2)}</p>
      </div>
    `
  });
};
