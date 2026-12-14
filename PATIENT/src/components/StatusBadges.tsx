import React from 'react';
import { AppointmentStatus, DoctorStatus, InpatientCategory } from '../types/patient';

export const DoctorStatusBadge: React.FC<{ status: DoctorStatus }> = ({ status }) => {
  const config: Record<
    DoctorStatus,
    { label: string; dot: string; bg: string; text: string; border: string }
  > = {
    available: {
      label: 'Available Now',
      dot: 'bg-[#1B7A4B]',
      bg: 'bg-[#EAF6EF]',
      text: 'text-[#145C38]',
      border: 'border-[#BFE3CE]',
    },
    in_consultation: {
      label: 'In Consultation',
      dot: 'bg-[#0F6E5C] animate-pulse',
      bg: 'bg-[#E8F3F0]',
      text: 'text-[#0B5648]',
      border: 'border-[#BADCD4]',
    },
    short_break: {
      label: 'Short Break',
      dot: 'bg-[#C86D2D]',
      bg: 'bg-[#FDF3EB]',
      text: 'text-[#9A4F1B]',
      border: 'border-[#F2D3B8]',
    },
    emergency_hold: {
      label: 'Emergency Hold',
      dot: 'bg-[#B9382C]',
      bg: 'bg-[#FCEEEC]',
      text: 'text-[#8F281F]',
      border: 'border-[#F2C7C2]',
    },
    off_duty: {
      label: 'Off Duty',
      dot: 'bg-[#55635D]',
      bg: 'bg-[#F1F3EF]',
      text: 'text-[#44514B]',
      border: 'border-[#D9DFD7]',
    },
  };

  const c = config[status];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium ${c.bg} ${c.text} ${c.border}`}
    >
      <span className={`h-2 w-2 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
};

export const AppointmentStatusBadge: React.FC<{ status: AppointmentStatus }> = ({ status }) => {
  const config: Record<
    AppointmentStatus,
    { label: string; bg: string; text: string; border: string }
  > = {
    waiting: {
      label: 'Waiting',
      bg: 'bg-[#F1F3EF]',
      text: 'text-[#31403A]',
      border: 'border-[#D9DFD7]',
    },
    in_consultation: {
      label: 'In Suite',
      bg: 'bg-[#E8F3F0]',
      text: 'text-[#0B5648]',
      border: 'border-[#A7D5C9]',
    },
    completed: {
      label: 'Completed',
      bg: 'bg-[#EAF6EF]',
      text: 'text-[#145C38]',
      border: 'border-[#BFE3CE]',
    },
    late: {
      label: 'Marked Late',
      bg: 'bg-[#FDF3EB]',
      text: 'text-[#9A4F1B]',
      border: 'border-[#F2D3B8]',
    },
    review_later: {
      label: 'Review Later',
      bg: 'bg-[#FDF3EB]',
      text: 'text-[#9A4F1B]',
      border: 'border-[#F2D3B8]',
    },
    admitted: {
      label: 'Admitted / Stay',
      bg: 'bg-[#EBF3FD]',
      text: 'text-[#1D4E89]',
      border: 'border-[#BDD5F5]',
    },
    cancelled: {
      label: 'Cancelled',
      bg: 'bg-[#FCEEEC]',
      text: 'text-[#8F281F]',
      border: 'border-[#F2C7C2]',
    },
  };

  const c = config[status];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${c.bg} ${c.text} ${c.border}`}
    >
      {c.label}
    </span>
  );
};

export const InpatientCategoryBadge: React.FC<{ category: InpatientCategory }> = ({
  category,
}) => {
  const styles: Record<InpatientCategory, string> = {
    Admit: 'border-[#BDD5F5] bg-[#EBF3FD] text-[#1D4E89]',
    ICU: 'border-[#F2D3B8] bg-[#FDF3EB] text-[#9A4F1B]',
    Critical: 'border-[#F2C7C2] bg-[#FCEEEC] text-[#8F281F] font-semibold',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${styles[category]}`}
    >
      {category}
    </span>
  );
};
