const MARKER = '<!--$!--><template data-dgst="';

/**
 * Next.js 15.5 recovers a segment error.tsx inside the render, so the HTTP
 * status stays 200. The server HTML carries Next's error template
 * (`<!--$!--><template data-dgst="`) and the client paints error.tsx from it. 503 is not one of
 * Next's HTTP access fallbacks (401, 403, 404). When that template is the
 * event document, answer 503 here.
 */
export async function eventLoadStatus(request, response) {
  const path = new URL(request.url).pathname;
  if (request.method !== "GET" && request.method !== "HEAD") return response;
  if (!/^\/e\/[^/]+\/?$/.test(path)) return response;
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html") || response.status !== 200) return response;

  let html;
  try {
    html = await response.clone().text();
  } catch {
    return response;
  }
  if (!html.includes(MARKER) || html.includes('id="__next_error__"')) return response;

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("transfer-encoding");
  headers.set("cache-control", "private, no-store");
  headers.set("x-robots-tag", "noindex");
  return new Response(html, { status: 503, headers });
}
