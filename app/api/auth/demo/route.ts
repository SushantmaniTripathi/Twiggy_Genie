import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDemoPersona } from '@/lib/auth/demo-personas';
import { buildEvalProfilePayload } from '@/lib/auth/eval-token';
import { checkEvalTokenRateLimit } from '@/lib/auth/rate-limit';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { createSupabaseServerClient } from '@/lib/db/supabase-server';
import { jsonError } from '@/lib/http/errors';

export const runtime = 'nodejs';

const DemoSchema = z.object({
  personaId: z.enum(['veg_blr', 'jain_mum', 'nonveg_che']),
});

export async function POST(request: Request) {
  try {
    const rate = await checkEvalTokenRateLimit(request, 20, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: { code: 'RATE_LIMITED', message: 'Too many demo sign-in attempts. Please wait a moment.' } },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
      );
    }

    const { personaId } = DemoSchema.parse(await request.json());
    const persona = getDemoPersona(personaId);
    if (!persona) {
      return NextResponse.json({ error: { code: 'INVALID_INPUT', message: 'Unknown demo persona.' } }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const email = `demo-${persona.id}-${crypto.randomUUID()}@demo.twiggy.local`;
    const password = crypto.randomBytes(24).toString('base64url');

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (createErr || !created.user) {
      throw new Error(`Failed to create demo account: ${createErr?.message ?? 'missing user'}`);
    }

    const profileRow = buildEvalProfilePayload(created.user.id, email, {
      city: persona.city,
      diet: persona.diet,
      allergens: persona.allergens,
      budget: persona.budget,
    });
    profileRow.is_eval = false;

    const { error: profErr } = await admin.from('profiles').insert(profileRow);
    if (profErr) {
      await admin.auth.admin.deleteUser(created.user.id).catch(() => {});
      throw new Error(`Failed to save demo profile: ${profErr.message}`);
    }

    const serverSupabase = await createSupabaseServerClient();
    const { error: signInErr } = await serverSupabase.auth.signInWithPassword({ email, password });
    if (signInErr) {
      throw new Error(`Demo session sign-in failed: ${signInErr.message}`);
    }

    return NextResponse.json({ ok: true, redirect: '/genie' }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}