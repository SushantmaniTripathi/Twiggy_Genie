import { createUIMessageStreamResponse, toUIMessageStream, type UIMessage } from 'ai';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractRetryAfterMs } from '@/lib/agent/model';
import { prepareGenieTurn, streamGenieTurn } from '@/lib/agent/run-genie';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ChatBodySchema = z.object({
  messages: z.array(z.unknown()).min(1).max(40),
  confirmOrderId: z.string().trim().min(1).max(200).optional(),
  confirmHighValue: z.boolean().optional(),
});

function resolveBaseUrl(request: Request): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  let closeSession: (() => Promise<void>) | null = null;
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();

    const body = ChatBodySchema.parse(await request.json());
    const domain = getDomainService();
    const { token, record } = await domain.createMcpToken(session.userId, 'genie-turn', 120);

    const prepared = await prepareGenieTurn({
      userId: session.userId,
      bearerToken: token,
      baseUrl: resolveBaseUrl(request),
      messages: body.messages as UIMessage[],
      revokeOnClose: async () => {
        await domain.revokeMcpToken(session.userId, record.id).catch(() => {});
      },
      explicitButtonConfirmationId: body.confirmOrderId,
      explicitButtonConfirmHighValue: body.confirmHighValue,
    });
    closeSession = prepared.close;

    const result = await streamGenieTurn(prepared);

    const uiStream = toUIMessageStream({
      stream: result.fullStream,
      tools: prepared.tools,
      onEnd: async () => {
        await prepared.close();
      },
      onError: (err) => {
        const retryMs = extractRetryAfterMs(err);
        if (retryMs !== null) {
          return `Groq rate limit reached. Retry in about ${Math.ceil(retryMs / 1000)} seconds.`;
        }
        return err instanceof Error ? err.message : 'Genie encountered an error.';
      },
    });

    return createUIMessageStreamResponse({ stream: uiStream });
  } catch (error) {
    if (closeSession) await closeSession().catch(() => {});
    const retryMs = extractRetryAfterMs(error);
    if (retryMs !== null) {
      const secs = Math.ceil(retryMs / 1000);
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: `Groq rate limit reached. Retry in ${secs}s.`,
            next_action: `Wait ${secs} seconds and send your message again.`,
          },
        },
        { status: 429, headers: { 'Retry-After': String(secs) } },
      );
    }
    return jsonError(error);
  }
}