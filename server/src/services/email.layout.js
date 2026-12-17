import { env } from '../config/env.js';
import { Settings } from '../models/Settings.js';

let chrome = { support: '', social: '', address: '', phone: '' };

export const loadChrome = async () => {
  try {
    const settings = await Settings.findOne({ key: 'store' })
      .select('supportEmail instagramUrl storeAddress storePhone')
      .lean();
    const social = String(settings?.instagramUrl || '').trim();
    chrome = {
      support: String(settings?.supportEmail || '').trim(),
      social: /^https?:\/\//i.test(social) ? social : '',
      address: String(settings?.storeAddress || '').trim(),
      phone: String(settings?.storePhone || '').trim(),
    };
  } catch {
    chrome = { support: '', social: '', address: '', phone: '' };
  }
};

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

export const storeUrl = (path = '/') => {
  const base = String(env.siteUrl || env.clientUrl || 'https://theruux.in').replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
};

export const links = {
  home: () => storeUrl('/'),
  shop: () => storeUrl('/shop'),
  account: () => storeUrl('/account'),
  orders: () => storeUrl('/account/orders'),
  order: (orderNumber) => storeUrl(`/account/orders/${encodeURIComponent(orderNumber)}`),
  contact: () => storeUrl('/contact'),
  returns: () => storeUrl('/help/returns'),
  privacy: () => storeUrl('/legal/privacy'),
  terms: () => storeUrl('/legal/terms'),
};

const supportAddress = () => {
  if (chrome.support) return chrome.support;
  if (env.supportEmail) return env.supportEmail;
  const match = String(env.emailFrom || '').match(/<([^>]+)>/);
  return match?.[1] || '';
};

export const supportEmail = supportAddress;

const logoUrl = () => 'https://theruux.in/brand/logo.png';

/** Mail apps fail on Cloudinary f_auto links: the file changes format and is marked private. */
export const emailImageUrl = (url) => {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/')) return `https://theruux.in${raw}`;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
  if (parsed.hostname !== 'res.cloudinary.com') return `${parsed.origin}${parsed.pathname}`;
  const uploaded = parsed.pathname.split('/upload/')[1] || '';
  const versionAt = uploaded.search(/(?:^|\/)(v\d+\/)/);
  const publicId = (versionAt >= 0 ? uploaded.slice(uploaded.indexOf('v', versionAt)) : uploaded).replace(/\.[a-z0-9]+$/i, '');
  const cloud = parsed.pathname.split('/')[1];
  if (!publicId || !cloud) return '';
  return `${parsed.origin}/${cloud}/image/upload/c_fill,f_jpg,g_auto,h_240,q_80,w_180/${publicId}.jpg`;
};

export const button = (href, label) =>
  `<a href="${esc(href)}" style="display:inline-block;background:#171717;color:#ffffff;text-decoration:none;padding:12px 20px;font-family:Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;">${esc(label)}</a>`;

export const buttons = (items) =>
  `<p style="margin:28px 0 0;">${items
    .filter((item) => item?.href)
    .map((item, index) => `${index ? '&nbsp;&nbsp;' : ''}${button(item.href, item.label)}`)
    .join('')}</p>`;

const footerLink = (href, label) =>
  `<a href="${esc(href)}" style="color:#777777;text-decoration:underline;">${esc(label)}</a>`;

export const layout = ({ title, preheader, body }) => {
  const year = new Date().getFullYear();
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#F7F6F2;color:#171717;">
  <div style="display:none;max-height:0;overflow:hidden;">${esc(preheader || title)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F6F2;">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid #E8E6E0;">
          <tr>
            <td align="center" style="padding:28px 28px 18px;">
              <a href="${esc(links.home())}" style="text-decoration:none;color:#171717;">
                <img src="${esc(logoUrl())}" alt="TheRuux" width="200" height="47" style="display:block;margin:0 auto;border:0;width:200px;height:47px;" />
              </a>
              <p style="margin:14px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:13px;letter-spacing:0.16em;text-transform:uppercase;color:#777777;">Beyond boundaries.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px;"><div style="border-top:1px solid #E8E6E0;font-size:0;line-height:0;">&nbsp;</div></td>
          </tr>
          <tr>
            <td style="padding:28px;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#171717;">
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 28px;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#777777;">
              <div style="border-top:1px solid #E8E6E0;padding-top:18px;">
                <p style="margin:0;font-family:Georgia,'Times New Roman',serif;letter-spacing:0.14em;text-transform:uppercase;color:#171717;">TheRuux</p>
                <p style="margin:8px 0 0;">Beyond boundaries. Minimal on the surface. Personality in the details.</p>
                <p style="margin:12px 0 0;">
                  ${footerLink(links.home(), 'Website')}
                  &nbsp;·&nbsp; ${footerLink(links.shop(), 'Shop')}
                  &nbsp;·&nbsp; ${footerLink(links.orders(), 'Orders')}
                  &nbsp;·&nbsp; ${footerLink(links.contact(), 'Contact')}
                  &nbsp;·&nbsp; ${footerLink(links.returns(), 'Returns & exchanges')}
                  &nbsp;·&nbsp; ${footerLink(links.privacy(), 'Privacy')}
                  &nbsp;·&nbsp; ${footerLink(links.terms(), 'Terms')}
                </p>
                ${chrome.phone ? `<p style="margin:8px 0 0;">${esc(chrome.phone)}</p>` : ''}
                ${chrome.address ? `<p style="margin:8px 0 0;">${esc(chrome.address)}</p>` : ''}
                ${chrome.social ? `<p style="margin:8px 0 0;"><a href="${esc(chrome.social)}" style="color:#777777;">Instagram</a></p>` : ''}
                <p style="margin:12px 0 0;">This message is about your account or an order. It is sent because of that event, and it does not depend on a marketing subscription.</p>
                <p style="margin:12px 0 0;">© ${year} TheRuux. theruux.in</p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export const heading = (text) =>
  `<h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.15;font-weight:normal;letter-spacing:0.04em;">${esc(text)}</h1>`;

export const muted = (text) => `<p style="margin:0 0 12px;color:#777777;">${text}</p>`;

export const row = (label, value) =>
  `<tr>
    <td style="padding:7px 0;border-bottom:1px solid #E8E6E0;color:#777777;font-family:Helvetica,Arial,sans-serif;font-size:13px;">${esc(label)}</td>
    <td style="padding:7px 0;border-bottom:1px solid #E8E6E0;text-align:right;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#171717;">${value}</td>
  </tr>`;

export const table = (rows) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">${rows}</table>`;
