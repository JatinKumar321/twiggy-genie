import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getDb } from "@/db";
import { createTwiggyMcpServer } from "@/lib/mcp/server";
import { getAuthUserFromBearerToken } from "@/lib/services/auth";
import { extractBearerToken } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, Mcp-Session-Id",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  const token = extractBearerToken(request);
  if (!token) {
    return withCors(
      Response.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32001,
            message: "Unauthorized: missing Authorization Bearer token.",
          },
          id: null,
        },
        {
          status: 401,
          headers: {
            "WWW-Authenticate": 'Bearer realm="twiggy-genie"',
          },
        }
      )
    );
  }

  const db = getDb();
  const user = await getAuthUserFromBearerToken(db, token);
  if (!user) {
    return withCors(
      Response.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32001,
            message: "Unauthorized: invalid or revoked bearer token.",
          },
          id: null,
        },
        {
          status: 401,
          headers: {
            "WWW-Authenticate": 'Bearer realm="twiggy-genie", error="invalid_token"',
          },
        }
      )
    );
  }

  const server = createTwiggyMcpServer({ db, user });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    return withCors(response);
  } catch (err) {
    console.error("MCP request error:", err);
    return withCors(
      Response.json(
        {
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal MCP server error." },
          id: null,
        },
        { status: 500 }
      )
    );
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

export async function GET() {
  return withCors(
    new Response(
      JSON.stringify({
        error: "Method Not Allowed. Use POST with Streamable HTTP JSON-RPC.",
      }),
      {
        status: 405,
        headers: {
          "Content-Type": "application/json",
          Allow: "POST, OPTIONS",
        },
      }
    )
  );
}

export async function DELETE() {
  return withCors(
    new Response(
      JSON.stringify({
        error: "Method Not Allowed. Server is stateless.",
      }),
      {
        status: 405,
        headers: {
          "Content-Type": "application/json",
          Allow: "POST, OPTIONS",
        },
      }
    )
  );
}
