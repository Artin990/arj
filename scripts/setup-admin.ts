import crypto from 'crypto';
import { hashAdminPassword } from '../src/lib/admin-auth';
import { buildOtpAuthUri, generateBase32Secret } from '../src/lib/totp';

const username = process.argv[2] || 'superadmin';
const password = process.argv[3] || crypto.randomBytes(12).toString('base64url');

const passwordHash = hashAdminPassword(password);
const totpSecret = generateBase32Secret(20);
const sessionSecret = crypto.randomBytes(32).toString('hex');
const otpAuthUri = buildOtpAuthUri({
  issuer: 'ARJ-Admin',
  accountName: username,
  secretBase32: totpSecret,
});

console.log('\n=== ARJ Super Admin Credentials (.env) ===\n');
console.log(`ADMIN_USERNAME="${username}"`);
console.log(`ADMIN_PASSWORD_HASH="${passwordHash}"`);
console.log(`ADMIN_TOTP_SECRET="${totpSecret}"`);
console.log(`ADMIN_SESSION_SECRET="${sessionSecret}"`);
console.log('\n=== Login Details (Save securely — password is NOT stored in plaintext) ===');
console.log(`Username: ${username}`);
console.log(`Password: ${password}`);
console.log(`Authenticator Secret (Manual Entry): ${totpSecret}`);
console.log(`Authenticator URI (QR): ${otpAuthUri}\n`);
