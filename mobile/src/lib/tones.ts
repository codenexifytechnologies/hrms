import type { Tone } from '@/components/ui';
import type { AttendanceStatus, LeaveStatus } from './types';

export const leaveTone: Record<LeaveStatus, Tone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Cancelled: 'neutral' };

/** Colour for any workflow status word used by the self-service modules (claims, trips, reviews, goals, letters…). */
export function statusTone(status: string | null | undefined): Tone {
  switch (status) {
    case 'Approved': case 'Paid': case 'Signed': case 'Completed': case 'Acknowledged': case 'Released': case 'OnTrack': case 'Booked': case 'Answered':
      return 'success';
    case 'Submitted': case 'Pending': case 'ManagerApproved': case 'SelfReview': case 'ManagerReview': case 'AtRisk': case 'Scheduled': case 'Draft': case 'Open':
      return 'warning';
    case 'Rejected': case 'Declined': case 'OffTrack': case 'Overdue':
      return 'danger';
    case 'NotStarted': case 'Cancelled': case 'Closed': case 'Ended':
      return 'neutral';
    default:
      return 'info';
  }
}

export const attendanceTone: Record<AttendanceStatus, Tone> = {
  Present: 'success', HalfDay: 'warning', Absent: 'danger', Leave: 'info', HalfDayLeave: 'info', Holiday: 'accent', WeeklyOff: 'neutral', NotMarked: 'neutral',
};
