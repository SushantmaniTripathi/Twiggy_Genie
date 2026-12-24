import crypto from 'node:crypto';

const TOKEN_PREFIX = 'twg_';

export function generateMcpToken(): { token: string; tokenHash: string; tokenPrefix: string } {
  const raw = crypto.randomBytes(32).toString('base64url');
  const token = `${TOKEN_PREFIX}${raw}`;
  const tokenHash = hashMcpToken(token);
  const tokenPrefix = token.slice(0, 12);
  return { token, tokenHash, tokenPrefix };
}

export function hashMcpToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateConfirmationId(): string {
  return `conf_${crypto.randomBytes(24).toString('base64url')}`;
}