import { NextResponse } from 'next/server';
import { EvalTokenRequestSchema, buildEvalProfilePayload, generateEvalCredentials } from '@/lib/auth/eval-token';
import { checkEvalTokenRateLimit } from '@/lib/auth/rate-limit';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { getDomainService } from '@/lib/domain';
import { jsonError } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const rate = await checkEvalTokenRateLimit(request, 30, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many eval token requests.',
            next_action: `Wait ${rate.retryAfterSeconds} seconds and retry.`,
          },
        },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_INPUT',
            message: 'Request body must be valid JSON.',
            next_action: 'Send JSON with diet, allergens, city, and optional budget.',
          },
        },
        { status: 400 },
      );
    }

    const input = EvalTokenRequestSchema.parse(rawBody);
    const admin = getSupabaseAdmin();
    const { email, password } = generateEvalCredentials();

    const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (userErr || !createdUser.user) {
      throw new Error(`Failed to create eval user: ${userErr?.message ?? 'missing user'}`);
    }

    const profileRow = buildEvalProfilePayload(createdUser.user.id, email, input);
    const { error: profileErr } = await admin.from('profiles').insert(profileRow);
    if (profileErr) {
      await admin.auth.admin.deleteUser(createdUser.user.id).catch(() => {});
      throw new Error(`Failed to create eval profile: ${profileErr.message}`);
    }

    const domain = getDomainService();
    const { token } = await domain.createMcpToken(createdUser.user.id, 'eval', 24 * 60 * 60);
    return NextResponse.json({ token }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}