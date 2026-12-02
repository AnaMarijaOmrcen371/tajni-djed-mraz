// Tajni Djed Mraz — mali server bez ikakvih vanjskih paketa (samo Node.js 18+).
// Pokretanje: node server.js   (port iz varijable PORT, inače 3000)

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const INDEX = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PEOPLE = 60;
const LOBBY_TTL_DAYS = 60; // lobiji stariji od ovoga se brišu

// ---------- spremanje ----------
let lobbies = {};
try { lobbies = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { lobbies = {}; }

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFile(tmp, JSON.stringify(lobbies), err => {
      if (!err) fs.rename(tmp, DATA_FILE, () => {});
    });
  }, 200);
}

function cleanup() {
  const limit = Date.now() - LOBBY_TTL_DAYS * 864e5;
  let changed = false;
  for (const c in lobbies) if (lobbies[c].created < limit) { delete lobbies[c]; changed = true; }
  if (changed) save();
}
setInterval(cleanup, 36e5); cleanup();

// ---------- pomoćne ----------
const rnd = n => crypto.randomInt(n);
const token = () => crypto.randomBytes(18).toString('base64url');
const id = () => crypto.randomBytes(6).toString('hex');
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function newCode() {
  let c;
  do { c = Array.from({ length: 5 }, () => ALPH[rnd(ALPH.length)]).join(''); } while (lobbies[c]);
  return c;
}

// Izmiješaj sve i poveži u jedan krug: svatko kupuje sljedećem. Nitko ne dobiva sebe.
function draw(people) {
  const a = people.map(p => p.id);
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  const pairs = {};
  a.forEach((g, i) => { pairs[g] = a[(i + 1) % a.length]; });
  return pairs;
}

function publicView(L, me) {
  return {
    code: L.code, title: L.title, budget: L.budget, date: L.date,
    target: L.target, locked: !!L.pairs,
    people: L.people.map(p => ({ id: p.id, name: p.name })),
    me: me ? { id: me.id, name: me.name, admin: me.id === L.adminId } : null,
    gift: me && L.pairs ? (L.people.find(p => p.id === L.pairs[me.id]) || {}).name || null : null,
  };
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', ch => { data += ch; if (data.length > 10000) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('bad json')); } });
  });
}

// jednostavno ograničenje broja zahtjeva po IP adresi
const hits = new Map();
function limited(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now(), h = hits.get(ip) || { n: 0, t: now };
  if (now - h.t > 60000) { h.n = 0; h.t = now; }
  h.n++; hits.set(ip, h);
  return h.n > 300;
}
setInterval(() => hits.clear(), 10 * 60000);

// ---------- API ----------
async function api(req, res, parts) {
  if (limited(req)) return send(res, 429, { error: 'Previše zahtjeva, pričekaj malo.' });
  const body = req.method === 'POST' ? await readBody(req) : {};

  // POST /api/lobby  — novi lobi (osoba koja ga radi odmah se i upisuje)
  if (parts.length === 1 && req.method === 'POST') {
    const name = clean(body.name, 40);
    const target = parseInt(body.target, 10);
    if (!name) return send(res, 400, { error: 'Upiši svoje ime.' });
    if (!(target >= 3 && target <= MAX_PEOPLE)) return send(res, 400, { error: 'Broj sudionika mora biti od 3 do 60.' });
    const code = newCode();
    const me = { id: id(), name, token: token(), at: Date.now() };
    lobbies[code] = {
      code, title: clean(body.title, 60), budget: clean(body.budget, 30), date: clean(body.date, 40),
      target, created: Date.now(), adminId: me.id, people: [me], pairs: null,
    };
    save();
    return send(res, 200, { code, token: me.token });
  }

  const L = lobbies[(parts[1] || '').toUpperCase()];
  if (!L) return send(res, 404, { error: 'Lobi s tim kodom ne postoji.' });
  const me = L.people.find(p => p.token && p.token === (body.token || req.headers['x-token']));
  const action = parts[2] || '';

  // GET /api/lobby/:code
  if (!action && req.method === 'GET') return send(res, 200, publicView(L, me));
  if (req.method !== 'POST') return send(res, 405, { error: 'Nedozvoljeno.' });

  switch (action) {
    case 'join': {
      if (L.pairs) return send(res, 409, { error: 'Izvlačenje je već obavljeno.' });
      if (me) return send(res, 200, { token: me.token });
      const name = clean(body.name, 40);
      if (!name) return send(res, 400, { error: 'Upiši svoje ime.' });
      if (L.people.some(p => p.name.toLowerCase() === name.toLowerCase()))
        return send(res, 409, { error: 'To ime je već upisano. Dodaj prezime ili inicijal.' });
      if (L.people.length >= L.target) return send(res, 409, { error: 'Lobi je pun.' });
      const p = { id: id(), name, token: token(), at: Date.now() };
      L.people.push(p); save();
      return send(res, 200, { token: p.token });
    }
    case 'leave': {
      if (!me) return send(res, 403, { error: 'Nisi u ovom lobiju.' });
      if (L.pairs) return send(res, 409, { error: 'Izvlačenje je već obavljeno.' });
      if (me.id === L.adminId) return send(res, 409, { error: 'Organizator ne može izaći iz svog lobija.' });
      L.people = L.people.filter(p => p !== me); save();
      return send(res, 200, { ok: true });
    }
    case 'draw': {
      if (!me) return send(res, 403, { error: 'Prvo upiši svoje ime.' });
      if (!L.pairs) {
        if (L.people.length !== L.target) return send(res, 409, { error: 'Nisu se još svi upisali.' });
        L.pairs = draw(L.people); save();
      }
      return send(res, 200, publicView(L, me));
    }
    // --- samo organizator ---
    case 'remove': case 'target': case 'reset': {
      if (!me || me.id !== L.adminId) return send(res, 403, { error: 'Samo organizator to može.' });
      if (action === 'reset') { L.pairs = null; save(); return send(res, 200, { ok: true }); }
      if (L.pairs) return send(res, 409, { error: 'Prvo poništi izvlačenje.' });
      if (action === 'remove') {
        if (body.id === L.adminId) return send(res, 400, { error: 'Ne možeš ukloniti sebe.' });
        L.people = L.people.filter(p => p.id !== body.id);
      } else {
        const t = parseInt(body.target, 10);
        if (!(t >= 3 && t <= MAX_PEOPLE) || t < L.people.length)
          return send(res, 400, { error: 'Broj mora biti 3–60 i ne manji od broja upisanih.' });
        L.target = t;
      }
      save(); return send(res, 200, { ok: true });
    }
  }
  return send(res, 404, { error: 'Nepoznata radnja.' });
}

// ---------- server ----------
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean);
  try {
    if (parts[0] === 'api' && parts[1] === 'lobby') return await api(req, res, parts.slice(1));
    if (req.method === 'GET' && (parts.length === 0 || (parts[0] === 'l' && parts.length === 2))) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(INDEX);
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Nema te stranice.');
  } catch (e) {
    send(res, 400, { error: 'Neispravan zahtjev.' });
  }
}).listen(PORT, () => console.log('Tajni Djed Mraz radi na http://localhost:' + PORT));
