import { createHash, randomBytes } from 'node:crypto';

const days = Number(process.argv[2] || 7);
if (!Number.isInteger(days) || days < 1 || days > 3650) {
  console.error('用法：node scripts/generate-visitor-key.mjs [有效天数 1-3650]');
  process.exit(1);
}

const key = randomBytes(24).toString('base64url');
const record = {
  id: `visitor-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`,
  hash: createHash('sha256').update(key).digest('hex'),
  role: 'visitor',
  scope: 'reader',
  expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
};

console.log(JSON.stringify({ key, record }, null, 2));

