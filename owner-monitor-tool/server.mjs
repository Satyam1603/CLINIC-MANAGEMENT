import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONFIG_PATH = path.join(__dirname, 'owner-config.json');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const DIST_DIR = path.join(__dirname, 'dist');

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return { ownerUsername: 'thorat_owner', ownerPassword: 'ThoratOwner@2026', port: 4100 };
  }
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(
      STORE_PATH,
      JSON.stringify({ linkedHospitals: [], snapshots: {}, registeredClinics: {} }, null, 2),
      'utf8'
    );
  }
}

function readStore() {
  ensureStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      linkedHospitals: Array.isArray(parsed.linkedHospitals) ? parsed.linkedHospitals : [],
      snapshots: parsed.snapshots && typeof parsed.snapshots === 'object' ? parsed.snapshots : {},
      registeredClinics:
        parsed.registeredClinics && typeof parsed.registeredClinics === 'object'
          ? parsed.registeredClinics
          : {},
    };
  } catch {
    return { linkedHospitals: [], snapshots: {}, registeredClinics: {} };
  }
}

function writeStore(store) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

const activeTokens = new Map();

function createSessionToken(username) {
  const token = crypto.randomBytes(32).toString('hex');
  activeTokens.set(token, { username, createdAt: Date.now() });
  return token;
}

function getAuthenticatedUser(req) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  return activeTokens.get(token) || null;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const config = readConfig();
const PORT = Number(process.env.PORT || config.port || 4100);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return;
  }

  // Health check
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'thorat-owner-monitor-tool' });
  }

  // Register a new clinic / hospital from the Hospital Portal Gateway
  if (pathname === '/api/clinics/register' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const summary = body.summary;
      const state = body.state;
      if (!summary?.slug || !summary?.hospitalId || !state) {
        return sendJson(res, 400, { error: 'summary.slug, summary.hospitalId, and state are required' });
      }
      const slug = String(summary.slug).toLowerCase();
      const hospitalId = String(summary.hospitalId).toUpperCase();
      const store = readStore();
      store.registeredClinics[slug] = { summary: { ...summary, slug, hospitalId }, state };
      store.snapshots[hospitalId] = {
        hospitalId,
        clinicSlug: slug,
        clinicName: summary.clinicName || state.settings?.clinicName || slug,
        clinicAddress: summary.clinicAddress || '',
        clinicPhone: summary.clinicPhone || '',
        clinicEmail: summary.clinicEmail || '',
        gstOrRegNo: summary.gstOrRegNo || '',
        registeredAt: summary.registeredAt || new Date().toISOString(),
        syncedAt: new Date().toISOString(),
        doctors: Array.isArray(state.doctors) ? state.doctors : [],
        appointments: Array.isArray(state.appointments) ? state.appointments : [],
      };
      writeStore(store);
      return sendJson(res, 200, { ok: true, slug, hospitalId });
    } catch {
      return sendJson(res, 400, { error: 'Invalid registration payload' });
    }
  }

  // Hospital portal login verification across browsers
  if (pathname === '/api/clinics/login' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      const store = readStore();
      const matched = Object.values(store.registeredClinics).find((entry) => {
        const s = entry.summary;
        return (
          (s.slug.toLowerCase() === identifier ||
            s.loginUsername.toLowerCase() === identifier ||
            s.clinicEmail.toLowerCase() === identifier) &&
          (s.loginPassword === password || s.adminPin === password)
        );
      });
      if (!matched) {
        return sendJson(res, 401, { error: 'Invalid hospital login or password.' });
      }
      return sendJson(res, 200, { ok: true, summary: matched.summary, state: matched.state });
    } catch {
      return sendJson(res, 400, { error: 'Invalid login payload' });
    }
  }

  // Fetch registered clinic by slug for dedicated shareable clinic URL
  if (pathname.startsWith('/api/clinics/') && req.method === 'GET') {
    const slug = decodeURIComponent(pathname.replace('/api/clinics/', '')).toLowerCase();
    const store = readStore();
    const entry = store.registeredClinics[slug];
    if (!entry) {
      return sendJson(res, 404, { error: 'Clinic not found' });
    }
    return sendJson(res, 200, entry);
  }

  // Clinic Portal live sync endpoint (connects via unique hospitalId)
  if (pathname === '/api/sync' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const hospitalId = String(body.hospitalId || '').trim().toUpperCase();
      if (!hospitalId) {
        return sendJson(res, 400, { error: 'hospitalId is required' });
      }
      const store = readStore();
      store.snapshots[hospitalId] = {
        hospitalId,
        clinicName: body.clinicName || 'Registered Clinic',
        clinicAddress: body.clinicAddress || '',
        clinicPhone: body.clinicPhone || '',
        clinicEmail: body.clinicEmail || '',
        gstOrRegNo: body.gstOrRegNo || '',
        registeredAt: body.registeredAt || new Date().toISOString(),
        syncedAt: new Date().toISOString(),
        doctors: Array.isArray(body.doctors) ? body.doctors : [],
        appointments: Array.isArray(body.appointments) ? body.appointments : [],
      };
      writeStore(store);
      return sendJson(res, 200, { ok: true, hospitalId, syncedAt: store.snapshots[hospitalId].syncedAt });
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON payload' });
    }
  }

  // Owner login
  if (pathname === '/api/login' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const liveCfg = readConfig();
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (username !== liveCfg.ownerUsername || password !== liveCfg.ownerPassword) {
        return sendJson(res, 401, { error: 'Invalid owner login name or password.' });
      }
      const token = createSessionToken(username);
      return sendJson(res, 200, { ok: true, token, username });
    } catch {
      return sendJson(res, 400, { error: 'Invalid request' });
    }
  }

  // Protected Owner endpoints
  if (pathname.startsWith('/api/hospitals') || pathname === '/api/me' || pathname === '/api/logout') {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Unauthorized. Owner login required.' });
    }

    if (pathname === '/api/me' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, username: user.username });
    }

    if (pathname === '/api/logout' && req.method === 'POST') {
      const authHeader = req.headers['authorization'] || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      activeTokens.delete(token);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/hospitals' && req.method === 'GET') {
      const store = readStore();
      const hospitals = store.linkedHospitals.map((entry) => {
        const snap = store.snapshots[entry.hospitalId] || null;
        return {
          hospitalId: entry.hospitalId,
          label: entry.label || snap?.clinicName || entry.hospitalId,
          addedAt: entry.addedAt,
          connected: Boolean(snap),
          snapshot: snap,
        };
      });
      return sendJson(res, 200, { hospitals });
    }

    if (pathname === '/api/hospitals/add' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const hospitalId = String(body.hospitalId || '').trim().toUpperCase();
        const label = String(body.label || '').trim();
        if (!hospitalId) {
          return sendJson(res, 400, { error: 'Unique Hospital ID is required.' });
        }
        const store = readStore();
        const exists = store.linkedHospitals.some((h) => h.hospitalId === hospitalId);
        if (!exists) {
          store.linkedHospitals.push({
            hospitalId,
            label: label || undefined,
            addedAt: new Date().toISOString(),
          });
          writeStore(store);
        }
        return sendJson(res, 200, {
          ok: true,
          hospitalId,
          connected: Boolean(store.snapshots[hospitalId]),
        });
      } catch {
        return sendJson(res, 400, { error: 'Invalid request body' });
      }
    }

    if (pathname.startsWith('/api/hospitals/') && req.method === 'DELETE') {
      const targetId = decodeURIComponent(pathname.replace('/api/hospitals/', '')).toUpperCase();
      const store = readStore();
      store.linkedHospitals = store.linkedHospitals.filter((h) => h.hospitalId !== targetId);
      writeStore(store);
      return sendJson(res, 200, { ok: true });
    }
  }

  // Serve built React UI from dist/
  if (fs.existsSync(DIST_DIR)) {
    const cleanPath = pathname === '/' ? '/index.html' : pathname;
    const candidate = path.join(DIST_DIR, cleanPath);
    if (candidate.startsWith(DIST_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(candidate).pipe(res);
      return;
    }
    const indexHtml = path.join(DIST_DIR, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(indexHtml).pipe(res);
      return;
    }
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Owner Monitor Tool API is running. Build frontend with `npm run build` or run `npm run dev`.');
});

const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`Owner Monitor Tool running at http://${HOST}:${PORT}`);
});
