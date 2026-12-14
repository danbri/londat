#!/usr/bin/env node
// character-brain.mjs: a small HTTP endpoint that gives the Moglob SDF characters (docklands/layers/characters.js) a mood,
// a line to say and sometimes a goal, from the Claude Messages API. The page asks it only when the visitor ticks
// "Ask the AI endpoint" (Menu > Layers), and only with ?charbrain=http://localhost:8790/ in the page address.
// The API key stays here (ANTHROPIC_API_KEY); the page never sees it.
//
//   ANTHROPIC_API_KEY=... node cwplans/tools/character-brain.mjs [--port 8790] [--model claude-sonnet-5-5]
//   then open https://danbri.github.io/londat/docklands/?charbrain=http://localhost:8790/
//
// Input (POST JSON from the page): { character: {name, kind, mood, doing, said, lon, lat}, near: {places, building, water,
// park} (features_at), moods: [...], actions: [...] }. Output: { mood, say, action, goal: {lon, lat} | null }.
// Sent to the API: that input only. Each answer is logged to stdout. Model: Sonnet by default; the owner's rule is no
// Haiku without agreement (CLAUDE.md). Status: written 2026-12-14, not yet run against the API (no key in the session
// that wrote it). Skill: docklands-3d-page, "SDF characters".
import http from 'node:http';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('--port', 8790), MODEL = arg('--model', 'claude-sonnet-5-5'), KEY = process.env.ANTHROPIC_API_KEY;
if (!KEY) { console.error('Set ANTHROPIC_API_KEY.'); process.exit(1); }
const ORIGINS = new Set(['https://danbri.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080']);

const SYSTEM = `You give a small whimsical character in a 3D open-data map of the real world its next moment of behaviour.
The character is a toy-like shape made of signed distance fields (spheres, tori, boxes); it walks on real footpaths.
Be surprising but kind; never mention real people; no advertising; no unsafe or hurtful content.
Reply with one JSON object only, no prose: {"mood": one of the given moods, "say": a line of at most 120 characters that
reacts to the real place near it (or "" to stay quiet), "action": one of the given actions or null, "goal": {"lon": ..., "lat": ...}
within 400 m of the character, or null}.`;

async function think(input) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 300, system: SYSTEM, messages: [{ role: 'user', content: JSON.stringify(input) }] }),
  });
  if (!r.ok) throw new Error('API ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const j = await r.json(), text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('no JSON in the answer: ' + text.slice(0, 200));
  const o = JSON.parse(m[0]);
  return { mood: input.moods?.includes(o.mood) ? o.mood : null, say: typeof o.say === 'string' ? o.say.slice(0, 160) : '', action: input.actions?.includes(o.action) ? o.action : null,
    goal: o.goal && Number.isFinite(o.goal.lon) && Number.isFinite(o.goal.lat) ? { lon: o.goal.lon, lat: o.goal.lat } : null };
}

http.createServer(async (req, res) => {
  const origin = req.headers.origin; if (origin && ORIGINS.has(origin)) { res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'origin'); }
  res.setHeader('access-control-allow-methods', 'POST, OPTIONS'); res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('access-control-allow-private-network', 'true');   // Chrome: a public page asking a localhost endpoint
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
  let body = ''; for await (const c of req) { body += c; if (body.length > 20000) { res.writeHead(413); return res.end(); } }
  try { const input = JSON.parse(body), out = await think(input); console.log(new Date().toISOString(), input.character?.name, '->', JSON.stringify(out));
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); }
  catch (e) { console.error(e.message); res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: e.message })); }
}).listen(PORT, '127.0.0.1', () => console.log(`character-brain on http://127.0.0.1:${PORT}/ (model ${MODEL})`));
