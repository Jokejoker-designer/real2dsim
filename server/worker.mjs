// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cloudflare Workers entrypoint: edge Rate Limiting bindings (zero isolate RAM counters),
// hardened security headers on every response path, /kit/* & /pack/* & /checkup_core.js lockdown.
import { makeApp, mcpCors } from './app.mjs';

const enc = new TextEncoder();
const SEC_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
};

function sec(res) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SEC_HEADERS)) if (!h.has(k)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

async function clientHash(ip, secret) {
  if (!ip) return 'anon';
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`${ip}|${String(secret || '').slice(0, 16)}`)));
  return Array.from(digest.subarray(0, 10), b => b.toString(16).padStart(2, '0')).join('');
}

/** Persistent edge rate limiting via Cloudflare Workers Rate Limiting API bindings. Fails closed if binding is missing. */
async function checkEdgeLimit(env, bindingName, key) {
  const binding = env?.[bindingName];
  if (!binding || typeof binding.limit !== 'function') return { ok: false, status: 503 };
  const out = await binding.limit({ key });
  return out?.success ? { ok: true, status: 200 } : { ok: false, status: 429 };
}

function sliceStream(body, a, z) {
  let rd = null, pos = 0;
  return new ReadableStream({
    start() { rd = body.getReader(); },
    async pull(ctrl) {
      while (true) {
        const { done, value } = await rd.read();
        if (done) { ctrl.close(); return; }
        const start = pos, end = pos + value.byteLength;
        pos = end;
        if (end <= a) continue;
        const lo = Math.max(0, a - start);
        const hi = Math.min(value.byteLength, z + 1 - start);
        if (hi > lo) ctrl.enqueue(value.subarray(lo, hi));
        if (pos >= z + 1) { await rd.cancel().catch(() => {}); ctrl.close(); return; }
        if (hi > lo) return;
      }
    },
    cancel() { return rd?.cancel().catch(() => {}); }
  });
}

const sized = (body, n) => globalThis.FixedLengthStream ? body.pipeThrough(new FixedLengthStream(n)) : body;

/** The Worker. grade(measurements, objects) -> verdict: the map grading of real2dsim.com, which tools/build_site.mjs plugs in from outside this repository. */
export const site = ({ grade = null } = {}) => ({
  async fetch(req, env) {
    const u = new URL(req.url);
    const lowPath = u.pathname.toLowerCase();

    // Block internal pre-built packs, private checkup core, and direct /kit/* downloads (except L1 bridge serve_policy.py).
    if (lowPath.startsWith('/pack/') || lowPath === '/checkup_core.js') {
      return sec(new Response('', { status: 404 }));
    }
    if (lowPath.startsWith('/kit/')) {
      if (u.pathname !== '/kit/serve_policy.py' || (req.method !== 'GET' && req.method !== 'HEAD')) {
        return sec(new Response('', { status: 404 }));
      }
      const r = await env.ASSETS.fetch(new URL('/kit/serve_policy.py', u.origin));
      if (!r.ok) return sec(new Response('', { status: 404 }));
      const h = new Headers(r.headers);
      h.set('content-type', 'text/x-python; charset=utf-8');
      h.set('content-disposition', 'attachment; filename="serve_policy.py"');
      return sec(new Response(req.method === 'HEAD' ? null : r.body, { status: r.status, headers: h }));
    }

    const get = async p => { const r = await env.ASSETS.fetch(new URL('/' + p, u.origin)); if (!r.ok) throw new Error('asset_error'); return r; };
    const bytes = async p => new Uint8Array(await (await get(p)).arrayBuffer());

    if (u.pathname.startsWith('/media/')) {
      const r = await env.ASSETS.fetch(new URL(u.pathname, u.origin));
      if (!r.ok) return sec(r);
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
      if (!m) {
        const h = new Headers(r.headers);
        h.set('accept-ranges', 'bytes');
        return sec(new Response(r.body, { status: r.status, headers: h }));
      }
      const total = +(r.headers.get('content-length') || 0), a = +m[1], h = new Headers(r.headers);
      const whole = total > 0 && r.body ? null : new Uint8Array(await r.arrayBuffer()), size = whole ? whole.length : total, z = Math.min(m[2] ? +m[2] : size - 1, size - 1);
      if (!Number.isFinite(a) || a > z) { if (!whole) r.body.cancel().catch(() => {}); return sec(new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })); }
      h.set('content-range', `bytes ${a}-${z}/${size}`);
      h.set('accept-ranges', 'bytes');
      h.set('content-length', String(z - a + 1));
      return sec(new Response(whole ? whole.subarray(a, z + 1) : sized(sliceStream(r.body, a, z), z - a + 1), { status: 206, headers: h }));
    }

    const ip = req.headers.get('cf-connecting-ip') || 'unknown';
    const isApiOrMcp = u.pathname === '/mcp' || u.pathname.startsWith('/api/');

    if (isApiOrMcp && !(env.PASS_SECRET?.length >= 32)) {
      return sec(new Response('Service unavailable', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } }));
    }

    if ((u.pathname === '/api/pass' || u.pathname === '/api/kit') && req.method === 'POST') {
      const lim = await checkEdgeLimit(env, 'PASS_LIMITER', `${u.pathname.slice(5)}:${ip}`);
      if (!lim.ok) {
        return sec(new Response(JSON.stringify({ ok: false, missing: [lim.status === 503 ? 'Service unavailable' : 'Too many requests at once. Wait a minute and try again.'] }), { status: lim.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' } }));
      }
    }
    if (u.pathname === '/api/download') {
      const lim = await checkEdgeLimit(env, 'DOWNLOAD_LIMITER', `dl:${ip}`);
      if (!lim.ok) {
        return sec(new Response(lim.status === 503 ? 'Service unavailable' : 'Too many downloads at once. Wait a minute and open the link again.\nNhiều người đang tải cùng lúc. Đợi một phút rồi mở lại link.', { status: lim.status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' } }));
      }
      const pass = u.searchParams.get('pass') || '';
      const sig = pass.includes('.') ? pass.split('.')[1] : '';
      if (sig) {
        const tlim = await checkEdgeLimit(env, 'TOKEN_LIMITER', `tok:${sig}`);
        if (!tlim.ok) {
          return sec(new Response(tlim.status === 503 ? 'Service unavailable' : 'This link has been used too many times. Ask for a new one on the page or through MCP.\nLink này đã dùng quá nhiều lần. Xin lại từ trang hoặc qua MCP.', { status: tlim.status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' } }));
        }
      }
    }
    if (grade && u.pathname === '/api/checkup/evaluate' && req.method === 'POST') {
      const lim = await checkEdgeLimit(env, 'CHECKUP_LIMITER', `chk:${ip}`);
      if (!lim.ok) {
        return sec(new Response(JSON.stringify({ ok: false, error: lim.status === 503 ? 'Service unavailable' : 'Too many requests' }), { status: lim.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' } }));
      }
    }
    if (u.pathname === '/mcp' && req.method === 'POST') {
      const lim = await checkEdgeLimit(env, 'MCP_LIMITER', `mcp:${ip}`);
      if (!lim.ok) {
        return sec(new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: lim.status === 503 ? 'Service unavailable' : 'Too many requests' } }), { status: lim.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60', ...mcpCors(req, u) } }));
      }
    }

    if (!isApiOrMcp) {
      return sec(await env.ASSETS.fetch(req));
    }

    const cHash = await clientHash(ip, env.PASS_SECRET);
    const app = makeApp({
      secret: env.PASS_SECRET,
      minReadMs: typeof env.MCP_MIN_READ_MS === 'number' ? env.MCP_MIN_READ_MS : 5000,
      asset: bytes,
      made: async id => {
        const dir = await bytes(`pack/${id}.list`);
        return { dir, body: (await get(`pack/${id}.files`)).body, size: +(await (await get(`pack/${id}.size`)).text()) };
      },
      kit: () => bytes('pack/kit.zip'),
      grade,
      limitDownload: async () => (await checkEdgeLimit(env, 'MCP_LINK_LIMITER', `mcpdl:${ip}`)).ok
    });
    const res = await app(req, { clientKey: cHash });
    return sec(res || await env.ASSETS.fetch(req));
  }
});

export default site();
