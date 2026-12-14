export type DoctorStatus =
  | 'available'
  | 'in_consultation'
  | 'short_break'
  | 'emergency_hold'
  | 'off_duty';

export type AppointmentStatus =
  | 'waiting'
  | 'in_consultation'
  | 'completed'
  | 'late'
  | 'review_later'
  | 'admitted'
  | 'cancelled';

export type InpatientCategory = 'Admit' | 'ICU' | 'Critical';

export interface InpatientDetails {
  category: InpatientCategory;
  admittedDate: string; // YYYY-MM-DD
  admittedTime: string; // e.g. 08:25 PM
  admittedDay: string;  // e.g. Sunday
  wardOrBed?: string;
  stayNotes?: string;
}

export interface DoctorProfile {
  id: string;
  name: string;
  specialty: string;
  qualification: string;
  regNo: string;
  room: string;
  avgConsultMins: number;
  baseFee: number;
  whatsappNumber: string;
  status: DoctorStatus;
  statusNote: string;
  tokenPrefix: string;
  loginId: string;
  loginPassword: string;
}

export interface PrescriptionItem {
  id: string;
  medicine: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface BillLineItem {
  id: string;
  label: string;
  amount: number;
}

export interface WhatsAppLogEntry {
  id: string;
  timestamp: string;
  type:
    | 'booking_confirmation'
    | 'sms_booking'
    | 'queue_alert'
    | 'late_notice'
    | 'post_visit_summary'
    | 'inpatient_admission'
    | 'eod_report';
  recipient: string;
  preview: string;
  deliveryMode: 'wa.me' | 'sms' | 'webhook' | 'auto_queued';
}

export interface PatientVitals {
  bp?: string;
  temp?: string;
  pulse?: string;
  spo2?: string;
  weight?: string;
}

export interface PatientRecord {
  id: string;
  tokenNumber: string;
  tokenOrder: number;
  patientName: string;
  phone: string;
  age: number;
  gender: 'Female' | 'Male' | 'Other';
  doctorId: string;
  visitType: 'New Consultation' | 'Follow-up Visit' | 'Urgent Review' | 'Walk-in (Offline)';
  appointmentDate: string;
  appointmentSlot: string;
  chiefComplaint: string;
  patientNote?: string;
  registrationSource?: 'online' | 'offline_walkin';
  status: AppointmentStatus;
  inpatientDetails?: InpatientDetails;
  bookedAt: string;
  consultStartedAt?: string;
  completedAt?: string;
  lateMarkedAt?: string;
  vitals?: PatientVitals;
  diagnosis?: string;
  clinicalNotes?: string;
  prescriptions: PrescriptionItem[];
  prescriptionPhotoDataUrl?: string;
  prescriptionPhotoName?: string;
  billItems: BillLineItem[];
  discount: number;
  billAmount: number;
  paymentStatus: 'Pending' | 'Paid (UPI)' | 'Paid (Cash)' | 'Paid (Card)';
  invoiceNumber?: string;
  followUpDate?: string;
  followUpTime?: string;
  followUpInstructions?: string;
  whatsappNotifiedAt?: string;
  whatsappLog: WhatsAppLogEntry[];
}

export interface ClinicSettings {
  hospitalId: string;
  clinicSlug: string;
  loginUsername: string;
  loginPassword: string;
  hospitalRegisteredAt: string;
  ownerToolSyncUrl: string;
  autoSyncToOwnerTool: boolean;
  clinicName: string;
  clinicTagline: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicEmail: string;
  gstOrRegNo: string;
  doctorWhatsapp: string;
  autoMidnightDispatch: boolean;
  midnightDispatchTime: string;
  lastEodDispatchedDate?: string;
  whatsappMode: 'wa_link' | 'cloud_webhook';
  webhookUrl: string;
  webhookToken: string;
  clearQueueAfterMidnightExport: boolean;
}

export interface RegisteredHospitalSummary {
  slug: string;
  hospitalId: string;
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicEmail: string;
  gstOrRegNo: string;
  loginUsername: string;
  loginPassword: string;
  registeredAt: string;
}

export interface ClinicState {
  doctors: DoctorProfile[];
  appointments: PatientRecord[];
  settings: ClinicSettings;
  eodDispatchHistory: {
    id: string;
    date: string;
    dispatchedAt: string;
    patientCount: number;
    totalRevenue: number;
    channel: string;
    excelFileName: string;
  }[];
}
