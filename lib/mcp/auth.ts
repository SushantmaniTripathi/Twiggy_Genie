import type { AuthInfo } from '@modelcontextprotocol/server';
import { getDomainService } from '@/lib/domain';

export async function verifyMcpBearerToken(
  _req: Request,
  bearerToken?: string,
): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined;
  const resolved = await getDomainService().resolveUserByBearerToken(bearerToken);
  if (!resolved) return undefined;

  return {
    token: bearerToken,
    clientId: resolved.profile.id,
    scopes: ['mcp'],
    extra: {
      userId: resolved.profile.id,
      tokenId: resolved.tokenId,
    },
  };
}

export function getUserIdFromContext(ctx: { http?: { authInfo?: AuthInfo } }): string {
  const userId = ctx.http?.authInfo?.extra?.userId;
  if (typeof userId !== 'string' || !userId) {
    throw new Error('Authenticated user context missing.');
  }
  return userId;
}