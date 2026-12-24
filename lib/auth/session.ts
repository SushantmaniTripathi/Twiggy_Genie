import { createSupabaseServerClient } from '@/lib/db/supabase-server';
import { getDomainService, type ProfileRecord } from '@/lib/domain';

export async function getAuthenticatedSession(): Promise<{
  userId: string;
  email: string | null;
  profile: ProfileRecord | null;
} | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const domain = getDomainService();
  let profile: ProfileRecord | null = null;
  try {
    profile = await domain.getProfile(user.id);
  } catch {
    profile = null;
  }
  return { userId: user.id, email: user.email ?? null, profile };
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}