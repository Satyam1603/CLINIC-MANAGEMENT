import {
  ClinicPublicSettings,
  DoctorPublicProfile,
  PatientRecord,
  WhatsAppLogEntry,
} from '../types/patient';

export function cleanPhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function buildBookingWhatsAppText(
  record: PatientRecord,
  doctor: DoctorPublicProfile,
  settings: ClinicPublicSettings,
  approxWaitMins: number
): string {
  return [
    `*${settings.clinicName}*`,
    `Appointment Confirmed`,
    ``,
    `Patient: *${record.patientName}*`,
    `Token Number: *${record.tokenNumber}*`,
    `Doctor: ${doctor.name} (${doctor.room})`,
    `Date & Slot: ${record.appointmentDate} at ${record.appointmentSlot}`,
    `Approx Wait: ~${approxWaitMins} mins`,
    ``,
    `You can track the live token queue anytime on our Patient Portal.`,
    `If delayed, please inform reception so your slot can be held safely.`,
  ].join('\n');
}

export function buildBookingSMSText(
  record: PatientRecord,
  doctor: DoctorPublicProfile,
  settings: ClinicPublicSettings,
  approxWaitMins: number
): string {
  return `${settings.clinicName}: Booking confirmed for ${record.patientName}. Token ${record.tokenNumber} with ${doctor.name} on ${record.appointmentDate} at ${record.appointmentSlot}. Approx wait ~${approxWaitMins} mins. Room: ${doctor.room}.`;
}

export function buildPostVisitWhatsAppText(
  record: PatientRecord,
  doctor: DoctorPublicProfile,
  settings: ClinicPublicSettings
): string {
  const rxSummary =
    record.prescriptions.length > 0
      ? record.prescriptions
          .map(
            (r, i) =>
              `  ${i + 1}. ${r.medicine} — ${r.dosage} | ${r.frequency} x ${r.duration}${
                r.instructions ? ` (${r.instructions})` : ''
              }`
          )
          .join('\n')
      : '  - Refer to attached prescription / clinical advice';

  return [
    `*${settings.clinicName}* — Completed Consultation & Rx`,
    ``,
    `Patient: *${record.patientName}* (Token ${record.tokenNumber})`,
    `Doctor: ${doctor.name} (${doctor.specialty})`,
    `Diagnosis: ${record.diagnosis || 'Evaluated'}`,
    record.clinicalNotes ? `Advice: ${record.clinicalNotes}` : null,
    ``,
    `*Prescription Details:*`,
    rxSummary,
    ``,
    `*Invoice:* ${record.invoiceNumber || 'OPD'} · Rs. ${record.billAmount} (${record.paymentStatus})`,
    record.followUpDate
      ? `*Follow-up:* ${record.followUpDate}${record.followUpTime ? ` at ${record.followUpTime}` : ''}`
      : `*Follow-up:* As advised`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export function dispatchSMSMessage(
  recipientPhone: string,
  text: string,
  openLink = true
): WhatsAppLogEntry {
  const cleanNum = recipientPhone.replace(/[^\d+]/g, '');
  if (openLink && cleanNum) {
    const smsUrl = `sms:${cleanNum}?body=${encodeURIComponent(text)}`;
    window.open(smsUrl, '_self');
  }
  return {
    id: `sms-${Date.now()}`,
    timestamp: new Date().toISOString(),
    type: 'sms_booking',
    recipient: recipientPhone,
    preview: text.slice(0, 140),
    deliveryMode: 'sms',
  };
}

export function dispatchWhatsAppMessage(
  recipientPhone: string,
  text: string,
  type: WhatsAppLogEntry['type'],
  openLink = true
): WhatsAppLogEntry {
  const digits = cleanPhoneDigits(recipientPhone);
  if (openLink && digits) {
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return {
    id: `wa-${Date.now()}`,
    timestamp: new Date().toISOString(),
    type,
    recipient: recipientPhone,
    preview: text.slice(0, 140),
    deliveryMode: openLink ? 'wa.me' : 'auto_queued',
  };
}
