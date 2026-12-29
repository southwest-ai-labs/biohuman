// Isolated stateless CORS proxy for BYOK OpenAI-compatible gateways (zero storage of keys or bodies)
// Strict host allowlist prevents SSRF attacks.

const ALLOWED_UPSTREAM_HOSTS = new Set([
  'opencode.ai',
  'api.opencode.ai',
  'api.openai.com',
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
  'openrouter.ai',
  'api.groq.com',
]);

export function isAllowedUpstreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_UPSTREAM_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function handleByokCorsProxy(request: Request): Promise<Response> {
  const targetUrl = request.headers.get('x-swal-target-url') ?? '';
  if (!isAllowedUpstreamUrl(targetUrl)) {
    return new Response(
      JSON.stringify({
        error: 'forbidden_upstream',
        message: 'Target host is not in the stateless BYOK CORS allowlist.',
      }),
      { status: 403, headers: { 'content-type': 'application/json; charset=utf-8' } },
    );
  }

  const forwardHeaders = new Headers();
  const auth = request.headers.get('authorization');
  if (auth) forwardHeaders.set('authorization', auth);
  const ct = request.headers.get('content-type');
  if (ct) forwardHeaders.set('content-type', ct);

  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers: forwardHeaders,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
  });

  const respHeaders = new Headers();
  respHeaders.set('content-type', upstream.headers.get('content-type') ?? 'application/json; charset=utf-8');
  respHeaders.set('cache-control', 'no-store');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}
