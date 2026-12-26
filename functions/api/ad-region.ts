// Cloudflare Pages. No country, address or identifier is sent to the browser.
export function onRequestGet({ request }: { request: Request & { cf?: { country?: string } } }) {
  return Response.json(
    { eligible: request.cf?.country === 'BR' },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
