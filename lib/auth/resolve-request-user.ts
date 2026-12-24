import { extractBearerToken, getAuthenticatedSession } from './session';
import { getDomainService } from '@/lib/domain';

export async function resolveRequestUserId(request: Request): Promise<string | null> {
  const bearer = extractBearerToken(request);
  if (bearer) {
    const resolved = await getDomainService().resolveUserByBearerToken(bearer);
    return resolved?.profile.id ?? null;
  }
  const session = await getAuthenticatedSession();
  return session?.userId ?? null;
}