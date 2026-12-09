import crypto from 'crypto';
import { env } from '../config/env.js';

const key = () => crypto.createHash('sha256').update(env.jwtAccessSecret).digest();

export const encryptSecret = (plain) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
};

export const decryptSecret = (payload) => {
  const [iv, tag, data] = String(payload || '').split('.');
  if (!iv || !tag || !data) throw new Error('Stored secret is unreadable');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
};
