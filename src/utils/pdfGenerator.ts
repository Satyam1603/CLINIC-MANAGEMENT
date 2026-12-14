import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ClinicSettings, DoctorProfile, PatientRecord } from '../types/clinic';

const TEAL: [number, number, number] = [15, 110, 92];
const DARK_INK: [number, number, number] = [17, 28, 24];
const MUTED_INK: [number, number, number] = [85, 99, 93];
const LIGHT_BG: [number, number, number] = [245, 247, 245];
const BORDER_GRAY: [number, number, number] = [220, 224, 219];

function drawHeader(
  doc: jsPDF,
  settings: ClinicSettings,
  doctor: DoctorProfile,
  docTitle: string,
  docSubCode: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top accent bar
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Clinic title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...DARK_INK);
  doc.text(settings.clinicName, 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_INK);
  doc.text(settings.clinicAddress, 14, 24);
  doc.text(`Tel: ${settings.clinicPhone}  |  ${settings.clinicEmail}  |  Reg: ${settings.gstOrRegNo}`, 14, 29);

  // Right document badge
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER_GRAY);
  doc.roundedRect(pageWidth - 72, 11, 58, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...TEAL);
  doc.text(docTitle.toUpperCase(), pageWidth - 43, 19, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_INK);
  doc.text(docSubCode, pageWidth - 43, 26, { align: 'center' });

  // Divider
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.4);
  doc.line(14, 35, pageWidth - 14, 35);

  // Doctor & Patient strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_INK);
  doc.text(`Consulting Physician: ${doctor.name}`, 14, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_INK);
  doc.text(`${doctor.qualification} · ${doctor.specialty} · Reg: ${doctor.regNo}`, 14, 47);

  return 54;
}

function drawPatientBox(doc: jsPDF, record: PatientRecord, startY: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER_GRAY);
  doc.roundedRect(14, startY, pageWidth - 28, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_INK);
  doc.text(`Patient: ${record.patientName}`, 18, startY + 7);
  doc.text(`Token: ${record.tokenNumber}`, pageWidth - 52, startY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_INK);
  doc.text(
    `Age / Gender: ${record.age} yrs / ${record.gender}   |   Contact: ${record.phone}`,
    18,
    startY + 13
  );
  doc.text(
    `Visit Date: ${record.appointmentDate}   |   Slot: ${record.appointmentSlot}   |   Type: ${record.visitType}`,
    18,
    startY + 18.5
  );

  return startY + 28;
}

export function downloadAppointmentTicketPDF(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings,
  approxWaitMins: number
): void {
  const doc = new jsPDF();
  let y = drawHeader(doc, settings, doctor, 'Appointment Pass', `Token ${record.tokenNumber}`);
  y = drawPatientBox(doc, record, y);

  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...TEAL);
  doc.roundedRect(14, y, pageWidth - 28, 32, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...TEAL);
  doc.text(`Confirmed Queue Token: ${record.tokenNumber}`, 20, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK_INK);
  doc.text(
    `Estimated Wait: ~${approxWaitMins} mins   |   Room: ${doctor.room}   |   Fee: Rs. ${record.billAmount}`,
    20,
    y + 18
  );
  doc.text(
    `Source: ${record.registrationSource === 'offline_walkin' ? 'Walk-in Reception Desk' : 'Online Patient Portal'}`,
    20,
    y + 25
  );

  y += 40;

  autoTable(doc, {
    startY: y,
    head: [['Appointment Detail', 'Information']],
    body: [
      ['Clinic', settings.clinicName],
      ['Doctor', `${doctor.name} (${doctor.specialty})`],
      ['Date & Slot', `${record.appointmentDate} at ${record.appointmentSlot}`],
      ['Symptoms / Reason', record.chiefComplaint || '-'],
      ['Patient Note', record.patientNote || '-'],
      [
        'Pre-Scheduled Follow-up',
        record.followUpDate
          ? `${record.followUpDate}${record.followUpTime ? ` at ${record.followUpTime}` : ''}`
          : 'Will be finalized after consultation',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: TEAL, textColor: 255, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { textColor: DARK_INK, fontSize: 9 },
    columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
    margin: { left: 14, right: 14 },
  });

  drawFooter(doc, doctor, settings);
  doc.save(`Appointment_${record.tokenNumber}_${record.patientName.replace(/\s+/g, '_')}.pdf`);
}

function drawFooter(doc: jsPDF, doctor: DoctorProfile, settings: ClinicSettings): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setDrawColor(...BORDER_GRAY);
  doc.line(14, pageHeight - 28, pageWidth - 14, pageHeight - 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_INK);
  doc.text(doctor.name, pageWidth - 14, pageHeight - 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED_INK);
  doc.text(`${doctor.qualification} · Reg: ${doctor.regNo}`, pageWidth - 14, pageHeight - 14, {
    align: 'right',
  });

  doc.text(
    `Generated electronically by ${settings.clinicName}. Valid without physical stamp.`,
    14,
    pageHeight - 14
  );
}

export function downloadInvoicePDF(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings
): void {
  const doc = new jsPDF();
  const invNo = record.invoiceNumber || `INV-${record.appointmentDate.replace(/-/g, '')}-${record.tokenNumber}`;
  let y = drawHeader(doc, settings, doctor, 'Tax Invoice', invNo);
  y = drawPatientBox(doc, record, y);

  const subtotal = record.billItems.reduce((sum, item) => sum + item.amount, 0);
  const netTotal = Math.max(0, subtotal - (record.discount || 0));

  autoTable(doc, {
    startY: y,
    head: [['#', 'Clinical Service / Procedure', 'Amount (INR)']],
    body: record.billItems.map((item, idx) => [
      String(idx + 1),
      item.label,
      `Rs. ${item.amount.toLocaleString('en-IN')}`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: TEAL, textColor: 255, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { textColor: DARK_INK, fontSize: 9 },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' },
      2: { cellWidth: 42, halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED_INK);
  doc.text(`Subtotal:`, pageWidth - 65, finalY);
  doc.text(`Rs. ${subtotal.toLocaleString('en-IN')}`, pageWidth - 14, finalY, { align: 'right' });

  doc.text(`Discount:`, pageWidth - 65, finalY + 6);
  doc.text(`- Rs. ${(record.discount || 0).toLocaleString('en-IN')}`, pageWidth - 14, finalY + 6, {
    align: 'right',
  });

  doc.setDrawColor(...BORDER_GRAY);
  doc.line(pageWidth - 70, finalY + 9, pageWidth - 14, finalY + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...DARK_INK);
  doc.text(`Total Payable:`, pageWidth - 65, finalY + 15);
  doc.setTextColor(...TEAL);
  doc.text(`Rs. ${netTotal.toLocaleString('en-IN')}`, pageWidth - 14, finalY + 15, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_INK);
  doc.text(`Payment Status: ${record.paymentStatus}`, 14, finalY + 15);

  if (record.followUpDate) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED_INK);
    doc.text(
      `Scheduled Follow-up: ${record.followUpDate}${record.followUpTime ? ` at ${record.followUpTime}` : ''}`,
      14,
      finalY + 24
    );
  }

  drawFooter(doc, doctor, settings);
  doc.save(`Invoice_${record.tokenNumber}_${record.patientName.replace(/\s+/g, '_')}.pdf`);
}

export function downloadPrescriptionPDF(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings
): void {
  const doc = new jsPDF();
  let y = drawHeader(doc, settings, doctor, 'Prescription (Rx)', `Token ${record.tokenNumber}`);
  y = drawPatientBox(doc, record, y);

  // Vitals strip
  const v = record.vitals || {};
  const vitalsParts = [
    v.bp ? `BP: ${v.bp}` : null,
    v.pulse ? `Pulse: ${v.pulse}` : null,
    v.temp ? `Temp: ${v.temp}` : null,
    v.spo2 ? `SpO2: ${v.spo2}` : null,
    v.weight ? `Weight: ${v.weight}` : null,
  ].filter(Boolean);

  if (vitalsParts.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...TEAL);
    doc.text('RECORDED VITALS:', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...DARK_INK);
    doc.text(vitalsParts.join('   |   '), 48, y);
    y += 7;
  }

  // Diagnosis & Complaint
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK_INK);
  doc.text('Chief Complaint:', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.text(record.chiefComplaint || 'OPD Consultation', 46, y, { maxWidth: 145 });
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.text('Clinical Diagnosis:', 14, y);
  doc.setTextColor(...TEAL);
  doc.text(record.diagnosis || 'Under clinical evaluation', 48, y, { maxWidth: 145 });
  y += 9;

  // Rx Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...DARK_INK);
  doc.text('Rx — Prescribed Medications', 14, y);
  y += 3;

  const rxRows =
    record.prescriptions.length > 0
      ? record.prescriptions.map((rx, idx) => [
          String(idx + 1),
          rx.medicine,
          rx.dosage,
          rx.frequency,
          rx.duration,
          rx.instructions || '-',
        ])
      : [['-', 'No systemic medications prescribed (lifestyle / observation advised)', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: y,
    head: [['#', 'Medicine', 'Dosage', 'Frequency', 'Duration', 'Instructions']],
    body: rxRows,
    theme: 'striped',
    headStyles: { fillColor: TEAL, textColor: 255, fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { textColor: DARK_INK, fontSize: 8.5 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 46, fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  let currentY = finalY;

  if (record.patientNote) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK_INK);
    doc.text('Patient Registration Note:', 14, currentY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED_INK);
    doc.text(record.patientNote, 58, currentY, { maxWidth: 136 });
    currentY += 8;
  }

  if (record.clinicalNotes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...DARK_INK);
    doc.text('Clinical Advice & Notes:', 14, currentY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED_INK);
    doc.text(record.clinicalNotes, 14, currentY + 5, { maxWidth: 180 });
    currentY += 16;
  }

  if (record.followUpDate) {
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...TEAL);
    doc.roundedRect(14, currentY, doc.internal.pageSize.getWidth() - 28, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...TEAL);
    doc.text(
      `Next Follow-up: ${record.followUpDate}${record.followUpTime ? ` at ${record.followUpTime}` : ''}`,
      18,
      currentY + 6
    );
    if (record.followUpInstructions) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...DARK_INK);
      doc.text(`Note: ${record.followUpInstructions}`, 18, currentY + 11);
    }
    currentY += 20;
  }

  if (record.prescriptionPhotoDataUrl) {
    if (currentY > 210) {
      drawFooter(doc, doctor, settings);
      doc.addPage();
      currentY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK_INK);
    doc.text(
      `Attached Handwritten / Uploaded Prescription (${record.prescriptionPhotoName || 'Photo'}):`,
      14,
      currentY
    );
    try {
      doc.addImage(record.prescriptionPhotoDataUrl, 'JPEG', 14, currentY + 4, 110, 75);
    } catch {
      // Ignore invalid image formats gracefully
    }
  }

  drawFooter(doc, doctor, settings);
  doc.save(`Prescription_${record.tokenNumber}_${record.patientName.replace(/\s+/g, '_')}.pdf`);
}

export function downloadFollowUpPDF(
  record: PatientRecord,
  doctor: DoctorProfile,
  settings: ClinicSettings
): void {
  const doc = new jsPDF();
  let y = drawHeader(doc, settings, doctor, 'Follow-up Plan', `Token ${record.tokenNumber}`);
  y = drawPatientBox(doc, record, y);

  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...TEAL);
  doc.roundedRect(14, y, pageWidth - 28, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...TEAL);
  doc.text('Confirmed Follow-up Schedule', 20, y + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...DARK_INK);
  const fDate = record.followUpDate || 'To be scheduled by patient on Clinic App';
  const fTime = record.followUpTime ? ` · ${record.followUpTime}` : '';
  doc.text(`${fDate}${fTime}`, 20, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_INK);
  doc.text(`Doctor: ${doctor.name} (${doctor.room})`, 20, y + 26);

  y += 42;

  autoTable(doc, {
    startY: y,
    head: [['Care Plan Field', 'Details']],
    body: [
      ['Primary Diagnosis', record.diagnosis || 'OPD Follow-up Review'],
      [
        'Preparation Instructions',
        record.followUpInstructions || 'Bring previous prescription, lab reports, and current medication list.',
      ],
      ['Active Medications Count', `${record.prescriptions.length} item(s) on current Rx`],
      [
        'When to Seek Urgent Care',
        'Visit emergency immediately if fever spikes > 103°F, chest pain, breathlessness, or severe dizziness occurs.',
      ],
      ['Clinic Reception / WhatsApp', `${settings.clinicPhone} · WhatsApp: ${settings.doctorWhatsapp}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: TEAL, textColor: 255, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { textColor: DARK_INK, fontSize: 9 },
    columnStyles: {
      0: { cellWidth: 55, fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  drawFooter(doc, doctor, settings);
  doc.save(`FollowUp_${record.tokenNumber}_${record.patientName.replace(/\s+/g, '_')}.pdf`);
}
