const DEFAULT_BACKEND_ORIGIN = "https://ticketflow-api.devtiven.com";
const ALLOWED_METHODS = "GET,POST,PUT,PATCH,DELETE,OPTIONS";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const backendOrigin = env?.BACKEND_ORIGIN || DEFAULT_BACKEND_ORIGIN;
    const allowedOrigins = (env?.ALLOWED_ORIGINS || "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);

    if (url.pathname.startsWith("/api")) {
      return proxyToBackend(request, backendOrigin, {
        cors: true,
        allowedOrigins,
      });
    }

    if (url.pathname.startsWith("/socket.io")) {
      return proxyToBackend(request, backendOrigin, {
        cors: true,
        allowedOrigins,
        isWebSocket: true,
      });
    }

    return proxyToBackend(request, backendOrigin, {
      cors: false,
      allowedOrigins,
    });
  },
};

function getCorsHeaders(request, allowedOrigins) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;

  const isAllowed =
    allowedOrigins.length === 0 || allowedOrigins.includes(origin);
  if (!isAllowed) return null;

  const reqHeaders =
    request.headers.get("Access-Control-Request-Headers") ||
    "Content-Type, Authorization, X-Organization-Id";

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": ALLOWED_METHODS,
    "Access-Control-Allow-Headers": reqHeaders,
    Vary: "Origin",
  };
}

async function proxyToBackend(
  request,
  backendOrigin,
  { cors, allowedOrigins, isWebSocket = false },
) {
  const url = new URL(request.url);
  const backendUrl = new URL(backendOrigin);
  const targetUrl = backendOrigin + url.pathname + url.search;

  const corsHeaders = cors ? getCorsHeaders(request, allowedOrigins) : null;

  // Handle CORS preflight without hitting the backend
  if (cors && request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders || {
        "Access-Control-Allow-Methods": ALLOWED_METHODS,
      },
    });
  }

  const newHeaders = new Headers(request.headers);
  newHeaders.set("Host", backendUrl.host);
  newHeaders.set("X-Forwarded-Host", url.host);
  newHeaders.set("X-Forwarded-Proto", url.protocol.replace(":", ""));
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp) {
    newHeaders.set("X-Real-IP", clientIp);
  }

  const isUpgrade =
    isWebSocket &&
    request.headers.get("Upgrade")?.toLowerCase() === "websocket";

  const modifiedRequest = new Request(targetUrl, {
    method: request.method,
    headers: newHeaders,
    body: ["GET", "HEAD"].includes(request.method) ? null : request.body,
    redirect: "manual",
  });

  try {
    const response = await fetch(modifiedRequest);

    // WebSocket 101 Switching Protocols responses must be returned directly
    if (isUpgrade && response.status === 101) {
      return response;
    }

    const newResponse = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers),
    });

    if (corsHeaders) {
      for (const [key, value] of Object.entries(corsHeaders)) {
        newResponse.headers.set(key, value);
      }
    }

    return newResponse;
  } catch (err) {
    console.error("Proxy upstream error:", err);
    return new Response(
      JSON.stringify({
        success: false,
        message: "Upstream API unavailable",
      }),
      {
        status: 502,
        headers: {
          "Content-Type": "application/json",
          ...(corsHeaders || {}),
        },
      },
    );
  }
}
