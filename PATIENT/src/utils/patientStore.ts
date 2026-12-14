import {
  DoctorPublicProfile,
  PatientRecord,
  PublicClinicData,
  WhatsAppLogEntry,
} from '../types/patient';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  'http://127.0.0.1:4100';

const OFFLINE_CACHE_PREFIX = 'patient_portal_cache_';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '');
}

export function getClinicSlugFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('clinic');
  if (querySlug) {
    const clean = sanitizeSlug(querySlug);
    return clean || null;
  }
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (!path || path === 'index.html') return null;
  const firstSegment = path.split('/')[0];
  return sanitizeSlug(firstSegment) || null;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '').slice(-10);
}

function createDefaultOfflineClinic(): PublicClinicData {
  return {
    settings: {
      hospitalId: 'THORAT-8421-HOSP',
      clinicSlug: 'thoratclinic',
      clinicName: "THORAT'S MULTISPECIALITY CLINIC",
      clinicTagline: 'Automated OPD Queue & Booking Desk',
      clinicAddress: '14, Heritage Medical Enclave, Shivajinagar, Pune 411005',
      clinicPhone: '+91 20 2553 8840',
      clinicEmail: 'desk@thoratclinic.in',
      gstOrRegNo: 'REG/MH-PN/2026/08412',
      whatsappMode: 'wa_link',
    },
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
      },
    ],
    appointments: [],
  };
}

function loadOfflineCache(slug: string): PublicClinicData | null {
  try {
    const raw = localStorage.getItem(`${OFFLINE_CACHE_PREFIX}${slug}`);
    if (raw) return JSON.parse(raw) as PublicClinicData;
    if (slug === 'thoratclinic') {
      const def = createDefaultOfflineClinic();
      localStorage.setItem(`${OFFLINE_CACHE_PREFIX}${slug}`, JSON.stringify(def));
      return def;
    }
    return null;
  } catch {
    return slug === 'thoratclinic' ? createDefaultOfflineClinic() : null;
  }
}

function saveOfflineCache(slug: string, data: PublicClinicData): void {
  try {
    localStorage.setItem(`${OFFLINE_CACHE_PREFIX}${slug}`, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchPublicClinic(
  slug: string,
  patientPhone: string
): Promise<{ data: PublicClinicData | null; notFound: boolean; offline: boolean }> {
  const cleanSlug = sanitizeSlug(slug) || 'thoratclinic';
  try {
    const res = await fetch(
      `${API_BASE}/api/public/clinics/${encodeURIComponent(cleanSlug)}?phone=${encodeURIComponent(
        patientPhone
      )}`
    );
    if (res.status === 404) {
      return { data: null, notFound: true, offline: false };
    }
    if (!res.ok) {
      return { data: loadOfflineCache(cleanSlug), notFound: false, offline: true };
    }
    const data = (await res.json()) as PublicClinicData;
    saveOfflineCache(cleanSlug, data);
    return { data, notFound: false, offline: false };
  } catch {
    const cached = loadOfflineCache(cleanSlug);
    return { data: cached, notFound: !cached, offline: true };
  }
}

export async function bookPatientAppointment(
  slug: string,
  payload: {
    patientName: string;
    phone: string;
    age: number;
    gender: 'Female' | 'Male' | 'Other';
    doctorId: string;
    visitType: PatientRecord['visitType'];
    appointmentDate: string;
    appointmentSlot: string;
    chiefComplaint: string;
    patientNote?: string;
    followUpDate?: string;
    followUpTime?: string;
    whatsappLog?: WhatsAppLogEntry[];
  },
  fallbackDoctor: DoctorPublicProfile
): Promise<{ ok: true; appointment: PatientRecord } | { ok: false; error: string }> {
  const cleanSlug = sanitizeSlug(slug) || 'thoratclinic';
  try {
    const res = await fetch(`${API_BASE}/api/clinics/${encodeURIComponent(cleanSlug)}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Could not confirm booking.' };
    }
    return { ok: true, appointment: data.appointment as PatientRecord };
  } catch {
    // Offline local fallback
    const cached = loadOfflineCache(cleanSlug);
    if (!cached) {
      return { ok: false, error: 'Cannot connect to clinic server.' };
    }
    const targetDigits = normalizePhoneDigits(payload.phone);
    const existingActive = cached.appointments.find(
      (a) =>
        a.appointmentDate === payload.appointmentDate &&
        normalizePhoneDigits(a.phone) === targetDigits &&
        ['waiting', 'in_consultation', 'late', 'review_later'].includes(a.status)
    );
    if (existingActive) {
      return {
        ok: false,
        error: `This mobile number already has an active appointment (Token ${existingActive.tokenNumber}).`,
      };
    }
    const dayAppointments = cached.appointments.filter(
      (a) => a.appointmentDate === payload.appointmentDate
    );
    const maxOrder = dayAppointments.reduce((m, a) => Math.max(m, a.tokenOrder || 0), 0);
    const nextOrder = maxOrder + 1;
    const tokenNumber = `${fallbackDoctor.tokenPrefix}-${String(nextOrder).padStart(2, '0')}`;
    const newRecord: PatientRecord = {
      id: `apt-${Date.now()}`,
      tokenNumber,
      tokenOrder: nextOrder,
      patientName: payload.patientName,
      phone: payload.phone,
      age: payload.age,
      gender: payload.gender,
      doctorId: payload.doctorId,
      visitType: payload.visitType,
      appointmentDate: payload.appointmentDate,
      appointmentSlot: payload.appointmentSlot,
      chiefComplaint: payload.chiefComplaint,
      patientNote: payload.patientNote,
      registrationSource: 'online',
      status: 'waiting',
      bookedAt: new Date().toISOString(),
      prescriptions: [],
      billItems: [
        { id: `bi-${Date.now()}`, label: 'OPD Consultation Fee', amount: fallbackDoctor.baseFee },
      ],
      discount: 0,
      billAmount: fallbackDoctor.baseFee,
      paymentStatus: 'Pending',
      followUpDate: payload.followUpDate,
      followUpTime: payload.followUpDate ? payload.followUpTime : undefined,
      whatsappLog: payload.whatsappLog || [],
      whatsappNotifiedAt: new Date().toISOString(),
    };
    saveOfflineCache(cleanSlug, {
      ...cached,
      appointments: [...cached.appointments, newRecord],
    });
    return { ok: true, appointment: newRecord };
  }
}

export async function updatePatientFollowUp(
  slug: string,
  appointmentId: string,
  phone: string,
  followUpDate: string,
  followUpTime: string,
  followUpInstructions: string
): Promise<boolean> {
  const cleanSlug = sanitizeSlug(slug) || 'thoratclinic';
  try {
    const res = await fetch(
      `${API_BASE}/api/clinics/${encodeURIComponent(cleanSlug)}/appointments/${encodeURIComponent(
        appointmentId
      )}/followup`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, followUpDate, followUpTime, followUpInstructions }),
      }
    );
    return res.ok;
  } catch {
    const cached = loadOfflineCache(cleanSlug);
    if (!cached) return false;
    cached.appointments = cached.appointments.map((a) =>
      a.id === appointmentId
        ? { ...a, followUpDate, followUpTime, followUpInstructions: followUpInstructions || a.followUpInstructions }
        : a
    );
    saveOfflineCache(cleanSlug, cached);
    return true;
  }
}

export async function appendPatientWhatsAppLog(
  slug: string,
  appointmentId: string,
  phone: string,
  entry: WhatsAppLogEntry
): Promise<void> {
  const cleanSlug = sanitizeSlug(slug) || 'thoratclinic';
  try {
    await fetch(
      `${API_BASE}/api/clinics/${encodeURIComponent(cleanSlug)}/appointments/${encodeURIComponent(
        appointmentId
      )}/log`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, entry }),
      }
    );
  } catch {
    // Ignore offline log push
  }
}

export function getDoctorQueueTelemetry(
  appointments: PatientRecord[],
  doctor: DoctorPublicProfile,
  date: string = getTodayISO()
) {
  const todayList = appointments
    .filter((a) => a.doctorId === doctor.id && a.appointmentDate === date)
    .sort((a, b) => a.tokenOrder - b.tokenOrder);

  const inConsultation = todayList.find((a) => a.status === 'in_consultation') || null;
  const waitingList = todayList.filter((a) => a.status === 'waiting');
  const holdList = todayList.filter((a) => a.status === 'late' || a.status === 'review_later');
  const completedList = todayList.filter((a) => a.status === 'completed');

  const currentToken = inConsultation
    ? inConsultation.tokenNumber
    : waitingList[0]?.tokenNumber ||
      completedList[completedList.length - 1]?.tokenNumber ||
      `${doctor.tokenPrefix}-00`;

  const ongoingOffset = inConsultation ? Math.ceil(doctor.avgConsultMins * 0.5) : 0;
  const nextAvailableWaitMins = ongoingOffset + waitingList.length * doctor.avgConsultMins;

  return {
    todayList,
    inConsultation,
    waitingList,
    holdList,
    completedList,
    currentToken,
    waitingCount: waitingList.length,
    nextAvailableWaitMins,
  };
}

export function getPatientWaitEstimate(
  appointments: PatientRecord[],
  record: PatientRecord,
  doctor: DoctorPublicProfile
): { patientsAhead: number; approxWaitMins: number; estimatedCallTime: string } {
  if (record.status === 'in_consultation') {
    return { patientsAhead: 0, approxWaitMins: 0, estimatedCallTime: 'In Suite Now' };
  }
  if (record.status === 'completed') {
    return { patientsAhead: 0, approxWaitMins: 0, estimatedCallTime: 'Completed' };
  }
  if (record.status === 'cancelled') {
    return { patientsAhead: 0, approxWaitMins: 0, estimatedCallTime: 'Cancelled' };
  }
  if (record.status === 'admitted') {
    return {
      patientsAhead: 0,
      approxWaitMins: 0,
      estimatedCallTime: record.inpatientDetails
        ? `${record.inpatientDetails.category} Ward`
        : 'Admitted',
    };
  }
  if (record.status === 'late' || record.status === 'review_later') {
    return {
      patientsAhead: 0,
      approxWaitMins: doctor.avgConsultMins,
      estimatedCallTime: 'On Hold — Check Reception',
    };
  }

  const sameDocToday = appointments
    .filter((a) => a.doctorId === doctor.id && a.appointmentDate === record.appointmentDate)
    .sort((a, b) => a.tokenOrder - b.tokenOrder);

  const hasOngoing = sameDocToday.some((a) => a.status === 'in_consultation');
  const waitingAhead = sameDocToday.filter(
    (a) => a.status === 'waiting' && a.tokenOrder < record.tokenOrder
  ).length;

  const ongoingBuffer = hasOngoing ? Math.ceil(doctor.avgConsultMins * 0.5) : 0;
  const approxWaitMins = ongoingBuffer + waitingAhead * doctor.avgConsultMins;

  const estDate = new Date(Date.now() + approxWaitMins * 60000);
  const estimatedCallTime = estDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return {
    patientsAhead: waitingAhead + (hasOngoing ? 1 : 0),
    approxWaitMins,
    estimatedCallTime,
  };
}

export function formatCurrencyINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}
