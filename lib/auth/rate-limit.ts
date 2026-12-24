import crypto from 'node:crypto';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  retryAfterSeconds: number;
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export async function checkEvalTokenRateLimit(
  request: Request,
  limit = 30,
  windowSeconds = 60,
): Promise<RateLimitResult> {
  const ip = getClientIp(request);
  const hashedIp = crypto.createHash('sha256').update(ip, 'utf8').digest('hex').slice(0, 32);
  const key = `eval_token:${hashedIp}`;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('check_rate_limit', {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    // Fail closed against abuse if DB rate limiter fails unexpectedly
    throw new Error(`Rate limit check failed: ${error.message}`);
  }
  const payload = data as { allowed: boolean; count: number; retry_after_seconds: number };
  return {
    allowed: Boolean(payload.allowed),
    count: Number(payload.count),
    retryAfterSeconds: Number(payload.retry_after_seconds ?? windowSeconds),
  };
}