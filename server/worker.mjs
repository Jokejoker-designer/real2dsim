// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The same server part on Cloudflare Workers. Static files come from the folder that tools/build_site.mjs writes.
import { makeApp } from './app.mjs';
let app;
export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname.startsWith('/pack/')) return new Response('', { status: 404 }); // half packages, only for join()
    const get = async p => { const r = await env.ASSETS.fetch(new URL('/' + p, u.origin)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r; }, bytes = async p => new Uint8Array(await (await get(p)).arrayBuffer());
    if (u.pathname.startsWith('/media/')) { // Safari only plays a film that is served in pieces, and plain static files are not
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || ''), r = await env.ASSETS.fetch(new URL(u.pathname, u.origin)); if (!m || !r.ok) return r;
      const b = new Uint8Array(await r.arrayBuffer()), a = +m[1], z = Math.min(m[2] ? +m[2] : 1e12, b.length - 1), h = new Headers(r.headers); if (a > z) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${b.length}` } });
      h.set('content-range', `bytes ${a}-${z}/${b.length}`); h.set('accept-ranges', 'bytes'); h.set('content-length', String(z - a + 1)); return new Response(b.subarray(a, z + 1), { status: 206, headers: h });
    }
    if (!app && !(env.PASS_SECRET?.length >= 32)) return new Response('PASS_SECRET is missing', { status: 500 });
    app ||= makeApp({ secret: env.PASS_SECRET, asset: bytes, made: async id => { const dir = await bytes(`pack/${id}.list`); return { dir, body: (await get(`pack/${id}.files`)).body, size: +(await (await get(`pack/${id}.size`)).text()) }; } });
    return await app(req) || env.ASSETS.fetch(req);
  }
};
