import * as XLSX from 'xlsx';
import { ClinicSettings, DoctorProfile, PatientRecord, WhatsAppLogEntry } from '../types/clinic';

export function cleanPhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function buildBookingWhatsAppText(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings,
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
    `You can track the live token queue anytime on our Clinic Dashboard.`,
    `If delayed, please inform reception so your slot can be held safely.`,
  ].join('\n');
}

export function buildLateAlertWhatsAppText(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings
): string {
  return [
    `*${settings.clinicName}*`,
    `Queue Status Update — Token *${record.tokenNumber}*`,
    ``,
    `Hello ${record.patientName},`,
    `Your turn with ${doctor.name} was called, and your token has been moved to *Late / Review Later* so the active queue can continue smoothly.`,
    ``,
    `When you arrive at the clinic, please check in at reception and the doctor will see you in the next available gap.`,
  ].join('\n');
}

export function buildBookingSMSText(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings,
  approxWaitMins: number
): string {
  return `${settings.clinicName}: Booking confirmed for ${record.patientName}. Token ${record.tokenNumber} with ${doctor.name} on ${record.appointmentDate} at ${record.appointmentSlot}. Approx wait ~${approxWaitMins} mins. Room: ${doctor.room}.`;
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

export function buildPostVisitWhatsAppText(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings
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
    record.prescriptionPhotoDataUrl
      ? `Rx Photo: Attached (${record.prescriptionPhotoName || 'Prescription Image'}) — included inside your Prescription PDF.`
      : null,
    ``,
    `*Invoice:* ${record.invoiceNumber || 'OPD'} · Rs. ${record.billAmount} (${record.paymentStatus})`,
    record.followUpDate
      ? `*Follow-up:* ${record.followUpDate}${record.followUpTime ? ` at ${record.followUpTime}` : ''}`
      : `*Follow-up:* As advised`,
    ``,
    `Your official *Invoice PDF*, *Prescription PDF*, and *Follow-up PDF* are ready in the Clinic Portal.`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export function buildDoctorEodSummaryText(
  appointments: PatientRecord[],
  settings: ClinicSettings,
  dateStr: string
): string {
  const dayRecords = appointments.filter((a) => a.appointmentDate === dateStr);
  const completed = dayRecords.filter((a) => a.status === 'completed');
  const lateOrHold = dayRecords.filter((a) => a.status === 'late' || a.status === 'review_later');
  const cancelled = dayRecords.filter((a) => a.status === 'cancelled');
  const waiting = dayRecords.filter((a) => a.status === 'waiting');
  const totalRevenue = completed.reduce((sum, a) => sum + (a.billAmount || 0), 0);

  const patientLines = dayRecords.slice(0, 15).map((r) => {
    const fUp = r.followUpDate ? ` | F/U: ${r.followUpDate}` : '';
    return `• ${r.tokenNumber} ${r.patientName} [${r.status.toUpperCase()}] | Dx: ${r.diagnosis || '-'} | Rs.${r.billAmount}${fUp}`;
  });

  return [
    `*${settings.clinicName}*`,
    `*12:00 AM End-of-Day Clinical Report* (${dateStr})`,
    ``,
    `Total Patients: *${dayRecords.length}*`,
    `Completed: ${completed.length} | Late/Hold: ${lateOrHold.length} | Waiting: ${waiting.length} | Cancelled: ${cancelled.length}`,
    `Total Billed Revenue: *Rs. ${totalRevenue.toLocaleString('en-IN')}*`,
    ``,
    `*Patient Ledger Snapshot:*`,
    ...(patientLines.length > 0 ? patientLines : ['• No patient records for today.']),
    ``,
    `Excel workbook (.xlsx) has been generated locally for archival and attached/shared via WhatsApp.`,
  ].join('\n');
}

export async function dispatchWhatsAppMessage(
  recipientPhone: string,
  text: string,
  type: WhatsAppLogEntry['type'],
  settings: ClinicSettings,
  openLink = true
): Promise<WhatsAppLogEntry> {
  const digits = cleanPhoneDigits(recipientPhone);

  if (settings.whatsappMode === 'cloud_webhook' && settings.webhookUrl.trim()) {
    try {
      await fetch(settings.webhookUrl.trim(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(settings.webhookToken ? { Authorization: `Bearer ${settings.webhookToken}` } : {}),
        },
        body: JSON.stringify({
          to: digits,
          message: text,
          type,
          clinic: settings.clinicName,
          sentAt: new Date().toISOString(),
        }),
      });
      return {
        id: `wa-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type,
        recipient: recipientPhone,
        preview: text.slice(0, 140),
        deliveryMode: 'webhook',
      };
    } catch {
      // Fall through to wa.me deep link if webhook fails
    }
  }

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

export function exportDailyExcelWorkbook(
  appointments: PatientRecord[],
  doctors: DoctorProfile[],
  settings: ClinicSettings,
  dateStr: string
): string {
  const dayRecords = appointments
    .filter((a) => a.appointmentDate === dateStr)
    .sort((a, b) => a.tokenOrder - b.tokenOrder);

  const doctorMap = new Map(doctors.map((d) => [d.id, d.name]));

  const ledgerRows = dayRecords.map((r) => ({
    'Token #': r.tokenNumber,
    'Patient Name': r.patientName,
    'WhatsApp Phone': r.phone,
    Age: r.age,
    Gender: r.gender,
    Doctor: doctorMap.get(r.doctorId) || r.doctorId,
    'Registration Source': r.registrationSource === 'offline_walkin' ? 'Walk-in (Offline)' : 'Online Portal',
    'Visit Type': r.visitType,
    Slot: r.appointmentSlot,
    Status: r.status.replace('_', ' ').toUpperCase(),
    'Stay Category': r.inpatientDetails ? r.inpatientDetails.category : 'OPD',
    'Admit Date': r.inpatientDetails?.admittedDate || '-',
    'Admit Time': r.inpatientDetails?.admittedTime || '-',
    'Admit Day': r.inpatientDetails?.admittedDay || '-',
    'Ward / Bed': r.inpatientDetails?.wardOrBed || '-',
    'Chief Complaint': r.chiefComplaint,
    'Patient Note': r.patientNote || '-',
    Diagnosis: r.diagnosis || '-',
    'Medications Prescribed': r.prescriptions.map((p) => `${p.medicine} (${p.frequency})`).join('; ') || '-',
    'Rx Photo Attached': r.prescriptionPhotoDataUrl
      ? `Yes (${r.prescriptionPhotoName || 'rx-photo.jpg'})`
      : 'No',
    'Rx Photo Data (Base64 Preview)': r.prescriptionPhotoDataUrl
      ? r.prescriptionPhotoDataUrl.slice(0, 32000)
      : '-',
    'Bill Amount (INR)': r.billAmount,
    'Payment Status': r.paymentStatus,
    'Invoice #': r.invoiceNumber || '-',
    'Follow-up Date': r.followUpDate || '-',
    'Follow-up Time': r.followUpTime || '-',
    'Follow-up Notes': r.followUpInstructions || '-',
  }));

  const completed = dayRecords.filter((r) => r.status === 'completed');
  const admitted = dayRecords.filter((r) => r.status === 'admitted');
  const paidRevenue = dayRecords
    .filter((r) => r.paymentStatus !== 'Pending' && r.status !== 'cancelled')
    .reduce((sum, r) => sum + (r.billAmount || 0), 0);
  const totalBilled = completed.reduce((sum, r) => sum + (r.billAmount || 0), 0);

  const summaryRows = [
    { Metric: 'Clinic Name', Value: settings.clinicName },
    { Metric: 'Report Date', Value: dateStr },
    { Metric: 'Generated At', Value: new Date().toLocaleString() },
    { Metric: 'Total Appointments', Value: dayRecords.length },
    { Metric: 'Completed Consultations', Value: completed.length },
    { Metric: 'Admitted / ICU / Critical', Value: admitted.length },
    { Metric: 'Waiting in Queue', Value: dayRecords.filter((r) => r.status === 'waiting').length },
    {
      Metric: 'Late / Review Later',
      Value: dayRecords.filter((r) => r.status === 'late' || r.status === 'review_later').length,
    },
    { Metric: 'Cancelled / No-Show', Value: dayRecords.filter((r) => r.status === 'cancelled').length },
    { Metric: 'Rx Photos Uploaded', Value: dayRecords.filter((r) => Boolean(r.prescriptionPhotoDataUrl)).length },
    { Metric: 'Total Billed (INR)', Value: totalBilled },
    { Metric: 'Collected Revenue (INR)', Value: paidRevenue },
    { Metric: 'Scheduled Follow-ups', Value: dayRecords.filter((r) => Boolean(r.followUpDate)).length },
  ];

  const rxPhotoRows = dayRecords
    .filter((r) => Boolean(r.prescriptionPhotoDataUrl))
    .map((r) => ({
      'Token #': r.tokenNumber,
      'Patient Name': r.patientName,
      Phone: r.phone,
      'Photo File Name': r.prescriptionPhotoName || 'prescription.jpg',
      'Image Base64 (Chunk 1)': (r.prescriptionPhotoDataUrl || '').slice(0, 32000),
      'Image Base64 (Chunk 2)': (r.prescriptionPhotoDataUrl || '').slice(32000, 64000) || '-',
    }));

  const wb = XLSX.utils.book_new();
  const wsLedger = XLSX.utils.json_to_sheet(
    ledgerRows.length > 0 ? ledgerRows : [{ Notice: `No appointments recorded for ${dateStr}` }]
  );
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  const wsPhotos = XLSX.utils.json_to_sheet(
    rxPhotoRows.length > 0 ? rxPhotoRows : [{ Notice: 'No prescription photos uploaded today' }]
  );

  wsLedger['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 16 },
    { wch: 6 },
    { wch: 10 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 13 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 26 },
    { wch: 26 },
    { wch: 26 },
    { wch: 32 },
    { wch: 22 },
    { wch: 28 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
  ];
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 42 }];
  wsPhotos['!cols'] = [{ wch: 10 }, { wch: 22 }, { wch: 16 }, { wch: 24 }, { wch: 40 }, { wch: 40 }];

  XLSX.utils.book_append_sheet(wb, wsLedger, 'Patient Ledger');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Daily Summary');
  XLSX.utils.book_append_sheet(wb, wsPhotos, 'Prescription Photos');

  const fileName = `Thorat_Clinic_EOD_Report_${dateStr}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
