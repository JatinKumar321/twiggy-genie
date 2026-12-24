import { getDb } from "@/db";
import { trackOrder } from "@/lib/services/order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

/**
 * Server-Sent Events (SSE) live order tracking stream, strictly scoped to the authenticated user.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  let user;
  try {
    user = await requireAuthUser(request);
  } catch (err) {
    return handleRouteError(err);
  }

  const { id } = await context.params;
  const db = getDb();

  // Verify ownership immediately before opening stream
  let initialOrder;
  try {
    initialOrder = await trackOrder(db, user.userId, id);
  } catch (err) {
    return handleRouteError(err);
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastStatus = "";

      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      request.signal.addEventListener("abort", () => {
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      });

      send("status", initialOrder);
      lastStatus = initialOrder.status;

      if (initialOrder.status === "DELIVERED" || initialOrder.status === "CANCELLED") {
        controller.close();
        return;
      }

      // Poll DB at most every 2s up to 55s (fits serverless execution limits; EventSource reconnects automatically)
      const startedAt = Date.now();
      const maxDurationMs = 55_000;

      while (!closed && Date.now() - startedAt < maxDurationMs) {
        await new Promise((r) => setTimeout(r, 2000));
        if (closed) break;
        try {
          const current = await trackOrder(db, user.userId, id);
          if (current.status !== lastStatus) {
            lastStatus = current.status;
            send("status", current);
          } else {
            send("heartbeat", { status: current.status, ts: new Date().toISOString() });
          }
          if (current.status === "DELIVERED" || current.status === "CANCELLED") {
            closed = true;
            controller.close();
            return;
          }
        } catch {
          closed = true;
          controller.close();
          return;
        }
      }

      if (!closed) {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
