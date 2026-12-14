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

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/[^\d]/g, '').slice(-10);
}

function createDefaultThoratClinicEntry() {
  const today = getTodayISO();
  const summary = {
    slug: 'thoratclinic',
    hospitalId: 'THORAT-8421-HOSP',
    clinicName: "THORAT'S MULTISPECIALITY CLINIC",
    clinicAddress: '14, Heritage Medical Enclave, Shivajinagar, Pune 411005',
    clinicPhone: '+91 20 2553 8840',
    clinicEmail: 'desk@thoratclinic.in',
    gstOrRegNo: 'REG/MH-PN/2026/08412',
    loginUsername: 'thoratclinic',
    loginPassword: 'ThoratClinic@2026',
    registeredAt: `${today}T08:00:00`,
  };
  const state = {
    doctors: [
      {
        id: 'doc-ananya',
        name: 'Dr. Ananya Deshmukh',
        specialty: 'Internal Medicine & General Physician',
        qualification: 'MD (Internal Medicine), MBBS',
        regNo: 'MMC-2016-48291',
        room: 'Suite 102 · Ground Floor',
        avgConsultMins: 12,
        baseFee: 600,
        whatsappNumber: '+919820112233',
        status: 'in_consultation',
        statusNote: 'Seeing scheduled OPD patients on time',
        tokenPrefix: 'A',
        loginId: 'ananya',
        loginPassword: 'Ananya@2026',
      },
      {
        id: 'doc-kabir',
        name: 'Dr. Kabir Malhotra',
        specialty: 'Orthopedics & Joint Care',
        qualification: 'MS (Ortho), DNB',
        regNo: 'MMC-2014-31904',
        room: 'Suite 204 · First Floor',
        avgConsultMins: 15,
        baseFee: 800,
        whatsappNumber: '+919820445566',
        status: 'available',
        statusNote: 'Ready for next orthopedic consultation',
        tokenPrefix: 'B',
        loginId: 'kabir',
        loginPassword: 'Kabir@2026',
      },
    ],
    appointments: [],
    settings: {
      hospitalId: summary.hospitalId,
      clinicSlug: summary.slug,
      loginUsername: summary.loginUsername,
      loginPassword: summary.loginPassword,
      hospitalRegisteredAt: summary.registeredAt,
      ownerToolSyncUrl: 'http://127.0.0.1:4100/api/sync',
      autoSyncToOwnerTool: true,
      clinicName: summary.clinicName,
      clinicTagline: 'Automated OPD Queue · Inpatient Wards & 12 AM Clinical Desk',
      clinicAddress: summary.clinicAddress,
      clinicPhone: summary.clinicPhone,
      clinicEmail: summary.clinicEmail,
      gstOrRegNo: summary.gstOrRegNo,
      doctorWhatsapp: '+919820112233',
      autoMidnightDispatch: true,
      midnightDispatchTime: '00:00',
      whatsappMode: 'wa_link',
      webhookUrl: '',
      webhookToken: '',
      clearQueueAfterMidnightExport: false,
    },
    eodDispatchHistory: [],
  };
  return { summary, state };
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const def = createDefaultThoratClinicEntry();
    const initialStore = {
      linkedHospitals: [
        {
          hospitalId: def.summary.hospitalId,
          label: def.summary.clinicName,
          addedAt: new Date().toISOString(),
          autoRegistered: true,
        },
      ],
      removedHospitalIds: [],
      snapshots: {
        [def.summary.hospitalId]: {
          hospitalId: def.summary.hospitalId,
          clinicSlug: def.summary.slug,
          clinicName: def.summary.clinicName,
          clinicAddress: def.summary.clinicAddress,
          clinicPhone: def.summary.clinicPhone,
          clinicEmail: def.summary.clinicEmail,
          gstOrRegNo: def.summary.gstOrRegNo,
          registeredAt: def.summary.registeredAt,
          syncedAt: new Date().toISOString(),
          doctors: def.state.doctors,
          appointments: def.state.appointments,
        },
      },
      registeredClinics: {
        [def.summary.slug]: def,
      },
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initialStore, null, 2), 'utf8');
  }
}

function readStore() {
  ensureStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    const store = {
      linkedHospitals: Array.isArray(parsed.linkedHospitals) ? parsed.linkedHospitals : [],
      removedHospitalIds: Array.isArray(parsed.removedHospitalIds) ? parsed.removedHospitalIds : [],
      snapshots: parsed.snapshots && typeof parsed.snapshots === 'object' ? parsed.snapshots : {},
      registeredClinics:
        parsed.registeredClinics && typeof parsed.registeredClinics === 'object'
          ? parsed.registeredClinics
          : {},
    };
    if (!store.registeredClinics['thoratclinic']) {
      store.registeredClinics['thoratclinic'] = createDefaultThoratClinicEntry();
    }
    return store;
  } catch {
    return {
      linkedHospitals: [],
      removedHospitalIds: [],
      snapshots: {},
      registeredClinics: { thoratclinic: createDefaultThoratClinicEntry() },
    };
  }
}

function writeStore(store) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function autoLinkHospital(store, hospitalId, label) {
  const cleanId = String(hospitalId || '').trim().toUpperCase();
  if (!cleanId) return;
  store.removedHospitalIds = (store.removedHospitalIds || []).filter((id) => id !== cleanId);
  const existing = store.linkedHospitals.find((h) => h.hospitalId === cleanId);
  if (!existing) {
    store.linkedHospitals.push({
      hospitalId: cleanId,
      label: label || undefined,
      addedAt: new Date().toISOString(),
      autoRegistered: true,
    });
  } else if (label && !existing.label) {
    existing.label = label;
  }
}

function sanitizeDoctorForPublic(doc) {
  return {
    id: doc.id,
    name: doc.name,
    specialty: doc.specialty,
    qualification: doc.qualification,
    regNo: doc.regNo,
    room: doc.room,
    avgConsultMins: doc.avgConsultMins,
    baseFee: doc.baseFee,
    whatsappNumber: doc.whatsappNumber,
    status: doc.status,
    statusNote: doc.statusNote,
    tokenPrefix: doc.tokenPrefix,
  };
}

function sanitizeAppointmentForPublic(apt, callerDigits) {
  const isOwner = callerDigits.length >= 7 && normalizePhoneDigits(apt.phone) === callerDigits;
  if (isOwner) {
    return apt;
  }
  return {
    id: apt.id,
    tokenNumber: apt.tokenNumber,
    tokenOrder: apt.tokenOrder,
    patientName: apt.patientName,
    phone: '',
    age: 0,
    gender: apt.gender || 'Other',
    doctorId: apt.doctorId,
    visitType: apt.visitType,
    appointmentDate: apt.appointmentDate,
    appointmentSlot: apt.appointmentSlot,
    chiefComplaint: '',
    status: apt.status,
    bookedAt: apt.bookedAt,
    prescriptions: [],
    billItems: [],
    discount: 0,
    billAmount: 0,
    paymentStatus: 'Pending',
    whatsappLog: [],
  };
}

const activeTokens = new Map();
const ownerResetTokens = new Map();

function writeConfig(nextConfig) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(nextConfig, null, 2), 'utf8');
}

function getKnownHospitalIds(store) {
  const ids = new Set();
  for (const h of store.linkedHospitals || []) {
    if (h?.hospitalId) ids.add(String(h.hospitalId).trim().toUpperCase());
  }
  for (const key of Object.keys(store.snapshots || {})) {
    if (key) ids.add(String(key).trim().toUpperCase());
  }
  for (const clinic of Object.values(store.registeredClinics || {})) {
    const hid = clinic?.summary?.hospitalId || clinic?.state?.settings?.hospitalId;
    if (hid) ids.add(String(hid).trim().toUpperCase());
  }
  return ids;
}

function verifyOwnerRecovery(liveCfg, store, username, verificationKey) {
  const cleanUser = String(username || '').trim();
  const cleanKey = String(verificationKey || '').trim();
  if (!cleanUser || !cleanKey || cleanUser !== liveCfg.ownerUsername) {
    return false;
  }
  if (liveCfg.recoveryKey && cleanKey === String(liveCfg.recoveryKey).trim()) {
    return true;
  }
  return getKnownHospitalIds(store).has(cleanKey.toUpperCase());
}

function findMatchingClinicForReset(store, identifier, hospitalId, clinicPhone) {
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanHospId = String(hospitalId || '').trim().toUpperCase();
  const phoneDigits = normalizePhoneDigits(clinicPhone || '');
  if (!cleanId || !cleanHospId || phoneDigits.length < 7) return null;

  return (
    Object.values(store.registeredClinics || {}).find((entry) => {
      const s = entry?.summary;
      if (!s) return false;
      const matchesIdentifier =
        s.slug?.toLowerCase() === cleanId ||
        s.loginUsername?.toLowerCase() === cleanId ||
        s.clinicEmail?.toLowerCase() === cleanId;
      const matchesHospitalId = String(s.hospitalId || '').trim().toUpperCase() === cleanHospId;
      const matchesPhone = normalizePhoneDigits(s.clinicPhone || '') === phoneDigits;
      return matchesIdentifier && matchesHospitalId && matchesPhone;
    }) || null
  );
}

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
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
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
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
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
  // Automatically registers its Unique Hospital Token onto the Owner Admin Portal!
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
      if (store.registeredClinics[slug]) {
        return sendJson(res, 409, { error: `Clinic slug "/${slug}" is already registered.` });
      }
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
      autoLinkHospital(store, hospitalId, summary.clinicName || state.settings?.clinicName || slug);
      writeStore(store);
      return sendJson(res, 200, { ok: true, slug, hospitalId, autoLinked: true });
    } catch {
      return sendJson(res, 400, { error: 'Invalid registration payload' });
    }
  }

  // Hospital portal login verification (returns ONLY the authenticated clinic)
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
          s.loginPassword === password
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

  // Hospital portal forgot-password identity verification
  if (pathname === '/api/clinics/forgot-password/verify' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const store = readStore();
      const matched = findMatchingClinicForReset(
        store,
        body.identifier,
        body.hospitalId,
        body.clinicPhone
      );
      if (!matched) {
        return sendJson(res, 401, {
          error: 'Hospital login, Unique Hospital Token, or registered clinic phone did not match.',
        });
      }
      return sendJson(res, 200, {
        ok: true,
        slug: matched.summary.slug,
        clinicName: matched.summary.clinicName,
        hospitalId: matched.summary.hospitalId,
      });
    } catch {
      return sendJson(res, 400, { error: 'Invalid verification payload' });
    }
  }

  // Hospital portal forgot-password reset
  if (pathname === '/api/clinics/forgot-password/reset' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: 'New password must be at least 6 characters.' });
      }
      const store = readStore();
      const matched = findMatchingClinicForReset(
        store,
        body.identifier,
        body.hospitalId,
        body.clinicPhone
      );
      if (!matched) {
        return sendJson(res, 401, {
          error: 'Hospital verification failed. Please re-verify your details.',
        });
      }
      matched.summary.loginPassword = newPassword;
      if (matched.state?.settings) {
        matched.state.settings.loginPassword = newPassword;
      }
      writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        slug: matched.summary.slug,
        clinicName: matched.summary.clinicName,
      });
    } catch {
      return sendJson(res, 400, { error: 'Invalid reset payload' });
    }
  }

  // Individual Doctor forgot-password reset
  const docResetMatch = pathname.match(/^\/api\/clinics\/([^/]+)\/doctors\/reset-password$/);
  if (docResetMatch && req.method === 'POST') {
    try {
      const slug = decodeURIComponent(docResetMatch[1]).toLowerCase();
      const body = await readJsonBody(req);
      const loginId = String(body.loginId || '').trim().toLowerCase();
      const phoneDigits = normalizePhoneDigits(body.whatsappNumber || '');
      const verificationCode = String(body.verificationCode || '').trim().toUpperCase();
      const newPassword = String(body.newPassword || '');

      if (!loginId || phoneDigits.length < 7 || !verificationCode) {
        return sendJson(res, 400, {
          error: 'Doctor Login ID, registered mobile number, and verification code are required.',
        });
      }
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: 'New password must be at least 6 characters.' });
      }

      const store = readStore();
      const entry = store.registeredClinics[slug];
      if (!entry || !Array.isArray(entry.state?.doctors)) {
        return sendJson(res, 404, { error: 'Clinic not found.' });
      }

      const clinicHospitalId = String(
        entry.summary?.hospitalId || entry.state?.settings?.hospitalId || ''
      )
        .trim()
        .toUpperCase();

      const docIndex = entry.state.doctors.findIndex((doc) => {
        const matchesId = String(doc.loginId || '').trim().toLowerCase() === loginId;
        const matchesPhone = normalizePhoneDigits(doc.whatsappNumber || '') === phoneDigits;
        const docRegNo = String(doc.regNo || '').trim().toUpperCase();
        const matchesVerification =
          (docRegNo && verificationCode === docRegNo) ||
          (clinicHospitalId && verificationCode === clinicHospitalId);
        return matchesId && matchesPhone && matchesVerification;
      });

      if (docIndex < 0) {
        return sendJson(res, 401, {
          error: 'Doctor Login ID, registered mobile number, or Reg. No. / Hospital Token did not match.',
        });
      }

      const updatedDoc = {
        ...entry.state.doctors[docIndex],
        loginPassword: newPassword,
      };
      entry.state.doctors[docIndex] = updatedDoc;

      if (clinicHospitalId && store.snapshots[clinicHospitalId]) {
        store.snapshots[clinicHospitalId].doctors = entry.state.doctors;
        store.snapshots[clinicHospitalId].syncedAt = new Date().toISOString();
      }
      writeStore(store);

      return sendJson(res, 200, {
        ok: true,
        doctorId: updatedDoc.id,
        doctorName: updatedDoc.name,
        loginId: updatedDoc.loginId,
      });
    } catch {
      return sendJson(res, 400, { error: 'Invalid doctor password reset payload' });
    }
  }

  // Public clinic view for the standalone Patient Portal (no doctor credentials or other patients' private data)
  const publicMatch = pathname.match(/^\/api\/public\/clinics\/([^/]+)$/);
  if (publicMatch && req.method === 'GET') {
    const slug = decodeURIComponent(publicMatch[1]).toLowerCase();
    const store = readStore();
    const entry = store.registeredClinics[slug];
    if (!entry) {
      return sendJson(res, 404, { error: 'Clinic not found' });
    }
    const callerDigits = normalizePhoneDigits(url.searchParams.get('phone') || '');
    const s = entry.state.settings || {};
    return sendJson(res, 200, {
      settings: {
        hospitalId: s.hospitalId || entry.summary.hospitalId,
        clinicSlug: slug,
        clinicName: s.clinicName || entry.summary.clinicName,
        clinicTagline: s.clinicTagline || 'Automated OPD Queue & Booking Desk',
        clinicAddress: s.clinicAddress || entry.summary.clinicAddress,
        clinicPhone: s.clinicPhone || entry.summary.clinicPhone,
        clinicEmail: s.clinicEmail || entry.summary.clinicEmail,
        gstOrRegNo: s.gstOrRegNo || entry.summary.gstOrRegNo,
        whatsappMode: s.whatsappMode || 'wa_link',
      },
      doctors: (entry.state.doctors || []).map(sanitizeDoctorForPublic),
      appointments: (entry.state.appointments || []).map((a) =>
        sanitizeAppointmentForPublic(a, callerDigits)
      ),
    });
  }

  // Patient Portal booking endpoint
  const bookMatch = pathname.match(/^\/api\/clinics\/([^/]+)\/book$/);
  if (bookMatch && req.method === 'POST') {
    try {
      const slug = decodeURIComponent(bookMatch[1]).toLowerCase();
      const body = await readJsonBody(req);
      const store = readStore();
      const entry = store.registeredClinics[slug];
      if (!entry) {
        return sendJson(res, 404, { error: 'Clinic not found' });
      }
      const doctors = entry.state.doctors || [];
      const appointments = entry.state.appointments || [];
      const doctor = doctors.find((d) => d.id === body.doctorId);
      if (!doctor) {
        return sendJson(res, 400, { error: 'Selected doctor not found.' });
      }
      const phone = String(body.phone || '').trim();
      const patientName = String(body.patientName || '').trim();
      const appointmentDate = String(body.appointmentDate || getTodayISO()).trim();
      if (!patientName || normalizePhoneDigits(phone).length < 7) {
        return sendJson(res, 400, { error: 'Valid patient name and mobile number are required.' });
      }

      const targetDigits = normalizePhoneDigits(phone);
      const existingActive = appointments.find(
        (a) =>
          a.appointmentDate === appointmentDate &&
          normalizePhoneDigits(a.phone) === targetDigits &&
          ['waiting', 'in_consultation', 'late', 'review_later'].includes(a.status)
      );
      if (existingActive) {
        const existingDoc = doctors.find((d) => d.id === existingActive.doctorId);
        return sendJson(res, 409, {
          error: `This mobile number already has an active appointment (Token ${existingActive.tokenNumber} with ${
            existingDoc?.name || 'another doctor'
          }).`,
        });
      }

      const dayAppointments = appointments.filter((a) => a.appointmentDate === appointmentDate);
      const maxOrder = dayAppointments.reduce((m, a) => Math.max(m, a.tokenOrder || 0), 0);
      const nextOrder = maxOrder + 1;
      const tokenNumber = `${doctor.tokenPrefix}-${String(nextOrder).padStart(2, '0')}`;

      const newRecord = {
        id: `apt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        tokenNumber,
        tokenOrder: nextOrder,
        patientName,
        phone,
        age: Math.max(1, Number(body.age) || 30),
        gender: body.gender || 'Other',
        doctorId: doctor.id,
        visitType: body.visitType || 'New Consultation',
        appointmentDate,
        appointmentSlot: body.appointmentSlot || '10:30 AM',
        chiefComplaint: String(body.chiefComplaint || '').trim() || 'General OPD consultation',
        patientNote: String(body.patientNote || '').trim() || undefined,
        registrationSource: 'online',
        status: 'waiting',
        bookedAt: new Date().toISOString(),
        prescriptions: [],
        billItems: [{ id: `bi-${Date.now()}`, label: 'OPD Consultation Fee', amount: doctor.baseFee }],
        discount: 0,
        billAmount: doctor.baseFee,
        paymentStatus: 'Pending',
        followUpDate: body.followUpDate || undefined,
        followUpTime: body.followUpDate ? body.followUpTime || '10:30 AM' : undefined,
        whatsappLog: Array.isArray(body.whatsappLog) ? body.whatsappLog : [],
        whatsappNotifiedAt: new Date().toISOString(),
      };

      entry.state.appointments = [...appointments, newRecord];
      const hospitalId = String(entry.summary.hospitalId || entry.state.settings?.hospitalId || '').toUpperCase();
      if (hospitalId && store.snapshots[hospitalId]) {
        store.snapshots[hospitalId].appointments = entry.state.appointments;
        store.snapshots[hospitalId].syncedAt = new Date().toISOString();
      }
      writeStore(store);
      return sendJson(res, 201, { ok: true, appointment: newRecord });
    } catch {
      return sendJson(res, 400, { error: 'Invalid booking payload' });
    }
  }

  // Patient Portal follow-up update
  const followUpMatch = pathname.match(/^\/api\/clinics\/([^/]+)\/appointments\/([^/]+)\/followup$/);
  if (followUpMatch && req.method === 'PATCH') {
    try {
      const slug = decodeURIComponent(followUpMatch[1]).toLowerCase();
      const aptId = decodeURIComponent(followUpMatch[2]);
      const body = await readJsonBody(req);
      const store = readStore();
      const entry = store.registeredClinics[slug];
      if (!entry) return sendJson(res, 404, { error: 'Clinic not found' });

      const callerDigits = normalizePhoneDigits(body.phone || '');
      const idx = (entry.state.appointments || []).findIndex((a) => a.id === aptId);
      if (idx < 0) return sendJson(res, 404, { error: 'Appointment not found' });

      const target = entry.state.appointments[idx];
      if (callerDigits.length < 7 || normalizePhoneDigits(target.phone) !== callerDigits) {
        return sendJson(res, 403, { error: 'Phone verification failed for this appointment.' });
      }

      entry.state.appointments[idx] = {
        ...target,
        followUpDate: body.followUpDate,
        followUpTime: body.followUpTime,
        followUpInstructions: body.followUpInstructions || target.followUpInstructions,
      };
      const hospitalId = String(entry.summary.hospitalId || '').toUpperCase();
      if (hospitalId && store.snapshots[hospitalId]) {
        store.snapshots[hospitalId].appointments = entry.state.appointments;
        store.snapshots[hospitalId].syncedAt = new Date().toISOString();
      }
      writeStore(store);
      return sendJson(res, 200, { ok: true, appointment: entry.state.appointments[idx] });
    } catch {
      return sendJson(res, 400, { error: 'Invalid follow-up payload' });
    }
  }

  // Patient Portal WhatsApp/SMS log append
  const logMatch = pathname.match(/^\/api\/clinics\/([^/]+)\/appointments\/([^/]+)\/log$/);
  if (logMatch && req.method === 'POST') {
    try {
      const slug = decodeURIComponent(logMatch[1]).toLowerCase();
      const aptId = decodeURIComponent(logMatch[2]);
      const body = await readJsonBody(req);
      const store = readStore();
      const entry = store.registeredClinics[slug];
      if (!entry) return sendJson(res, 404, { error: 'Clinic not found' });

      const callerDigits = normalizePhoneDigits(body.phone || '');
      const idx = (entry.state.appointments || []).findIndex((a) => a.id === aptId);
      if (idx < 0) return sendJson(res, 404, { error: 'Appointment not found' });

      const target = entry.state.appointments[idx];
      if (callerDigits.length < 7 || normalizePhoneDigits(target.phone) !== callerDigits) {
        return sendJson(res, 403, { error: 'Phone verification failed.' });
      }
      entry.state.appointments[idx] = {
        ...target,
        whatsappNotifiedAt: body.entry?.timestamp || new Date().toISOString(),
        whatsappLog: [...(target.whatsappLog || []), body.entry].filter(Boolean),
      };
      writeStore(store);
      return sendJson(res, 200, { ok: true });
    } catch {
      return sendJson(res, 400, { error: 'Invalid log payload' });
    }
  }

  // Fetch registered clinic by slug (for Doctor Portal sync / fresh browser entry)
  const clinicGetMatch = pathname.match(/^\/api\/clinics\/([^/]+)$/);
  if (clinicGetMatch && req.method === 'GET') {
    const slug = decodeURIComponent(clinicGetMatch[1]).toLowerCase();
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
      const incomingDoctors = Array.isArray(body.doctors) ? body.doctors : [];
      let mergedAppointments = Array.isArray(body.appointments) ? body.appointments : [];

      // Find matching registered clinic by slug or hospitalId and preserve recent online bookings
      const slug =
        String(body.clinicSlug || '').trim().toLowerCase() ||
        Object.keys(store.registeredClinics).find(
          (k) => String(store.registeredClinics[k]?.summary?.hospitalId || '').toUpperCase() === hospitalId
        );

      if (slug && store.registeredClinics[slug]?.state) {
        const serverApts = store.registeredClinics[slug].state.appointments || [];
        const incomingIds = new Set(mergedAppointments.map((a) => a.id));
        const now = Date.now();
        const recentOnlineOnly = serverApts.filter((a) => {
          if (incomingIds.has(a.id)) return false;
          const ageMs = now - Date.parse(a.bookedAt || '');
          return a.registrationSource === 'online' && !Number.isNaN(ageMs) && ageMs < 120000;
        });
        if (recentOnlineOnly.length > 0) {
          mergedAppointments = [...mergedAppointments, ...recentOnlineOnly];
        }
        store.registeredClinics[slug].state = {
          ...store.registeredClinics[slug].state,
          doctors: incomingDoctors,
          appointments: mergedAppointments,
          settings: body.settings
            ? { ...store.registeredClinics[slug].state.settings, ...body.settings }
            : store.registeredClinics[slug].state.settings,
        };
      }

      store.snapshots[hospitalId] = {
        hospitalId,
        clinicSlug: slug || '',
        clinicName: body.clinicName || 'Registered Clinic',
        clinicAddress: body.clinicAddress || '',
        clinicPhone: body.clinicPhone || '',
        clinicEmail: body.clinicEmail || '',
        gstOrRegNo: body.gstOrRegNo || '',
        registeredAt: body.registeredAt || new Date().toISOString(),
        syncedAt: new Date().toISOString(),
        doctors: incomingDoctors,
        appointments: mergedAppointments,
      };

      // Auto-link if not explicitly removed by Owner
      if (!(store.removedHospitalIds || []).includes(hospitalId)) {
        autoLinkHospital(store, hospitalId, body.clinicName || 'Registered Clinic');
      }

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

  // Owner forgot-password step 1: verify identity and issue short-lived resetToken
  if (pathname === '/api/owner/forgot-password/verify' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const liveCfg = readConfig();
      const store = readStore();
      const username = String(body.username || '').trim();
      const verificationKey = String(body.verificationKey || '').trim();

      if (!verifyOwnerRecovery(liveCfg, store, username, verificationKey)) {
        return sendJson(res, 401, {
          error: 'Owner login name, Recovery Key, or Linked Hospital Token did not match.',
        });
      }

      // Prune expired tokens before issuing a new one
      const now = Date.now();
      for (const [key, val] of ownerResetTokens.entries()) {
        if (val.expiresAt <= now) ownerResetTokens.delete(key);
      }

      const resetToken = crypto.randomBytes(24).toString('hex');
      ownerResetTokens.set(resetToken, { username, expiresAt: now + 10 * 60 * 1000 });
      return sendJson(res, 200, { ok: true, resetToken, username });
    } catch {
      return sendJson(res, 400, { error: 'Invalid verification request' });
    }
  }

  // Owner forgot-password step 2: validate resetToken and update ownerPassword
  if (pathname === '/api/owner/forgot-password/reset' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const resetToken = String(body.resetToken || '').trim();
      const newPassword = String(body.newPassword || '');
      const newRecoveryKey =
        typeof body.newRecoveryKey === 'string' ? body.newRecoveryKey.trim() : '';

      if (!resetToken || !username) {
        return sendJson(res, 400, { error: 'Reset token and username are required.' });
      }
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: 'New password must be at least 6 characters.' });
      }

      const record = ownerResetTokens.get(resetToken);
      if (!record || record.expiresAt <= Date.now() || record.username !== username) {
        ownerResetTokens.delete(resetToken);
        return sendJson(res, 401, {
          error: 'Reset session expired or invalid. Please verify your identity again.',
        });
      }

      const liveCfg = readConfig();
      if (username !== liveCfg.ownerUsername) {
        return sendJson(res, 401, { error: 'Invalid owner username.' });
      }

      const updatedCfg = {
        ...liveCfg,
        ownerPassword: newPassword,
        ...(newRecoveryKey ? { recoveryKey: newRecoveryKey } : {}),
      };
      writeConfig(updatedCfg);
      ownerResetTokens.delete(resetToken);

      // Invalidate existing active owner sessions on password reset
      for (const [tok, session] of activeTokens.entries()) {
        if (session.username === username) {
          activeTokens.delete(tok);
        }
      }

      return sendJson(res, 200, { ok: true, username });
    } catch {
      return sendJson(res, 400, { error: 'Invalid password reset request' });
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
          autoRegistered: Boolean(entry.autoRegistered),
          connected: Boolean(snap),
          snapshot: snap
            ? {
                ...snap,
                doctors: (snap.doctors || []).map(sanitizeDoctorForPublic),
              }
            : null,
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
        store.removedHospitalIds = (store.removedHospitalIds || []).filter((id) => id !== hospitalId);
        const exists = store.linkedHospitals.some((h) => h.hospitalId === hospitalId);
        if (!exists) {
          store.linkedHospitals.push({
            hospitalId,
            label: label || undefined,
            addedAt: new Date().toISOString(),
            autoRegistered: false,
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
      if (!store.removedHospitalIds.includes(targetId)) {
        store.removedHospitalIds.push(targetId);
      }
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

const HOST = process.env.HOST || '127.0.0.1';

server.listen(PORT, HOST, () => {
  console.log(`Owner Monitor Tool running at http://${HOST}:${PORT}`);
});
