import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const POLL_INTERVAL_MS = 2000;
const MAX_STREAM_MS = 45_000; // Close cleanly before Vercel function timeout; client reconnects.

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();

    const { id } = await context.params;
    const domain = getDomainService();
    // Validate ownership and existence before opening the SSE stream.
    const initial = await domain.trackOrder(userId, { orderId: id });

    const encoder = new TextEncoder();
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        const finish = () => {
          if (closed) return;
          closed = true;
          if (timer) clearTimeout(timer);
          try {
            controller.close();
          } catch {
            // Stream already closed.
          }
        };

        request.signal.addEventListener('abort', finish);

        let lastStatus = initial.status;
        send('status', initial);

        if (initial.status === 'DELIVERED' || initial.status === 'CANCELLED') {
          send('done', { status: initial.status });
          finish();
          return;
        }

        const tick = async () => {
          if (closed) return;
          if (Date.now() - startedAt >= MAX_STREAM_MS) {
            send('reconnect', { order_id: id, status: lastStatus });
            finish();
            return;
          }
          try {
            const current = await domain.trackOrder(userId, { orderId: id });
            if (current.status !== lastStatus) {
              lastStatus = current.status;
              send('status', current);
            } else {
              controller.enqueue(encoder.encode(': keepalive\n\n'));
            }
            if (current.status === 'DELIVERED' || current.status === 'CANCELLED') {
              send('done', { status: current.status });
              finish();
              return;
            }
          } catch {
            send('error', { message: 'Temporary tracking read failure.' });
            finish();
            return;
          }
          timer = setTimeout(tick, POLL_INTERVAL_MS);
        };

        timer = setTimeout(tick, POLL_INTERVAL_MS);
      },
      cancel() {
        closed = true;
        if (timer) clearTimeout(timer);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}