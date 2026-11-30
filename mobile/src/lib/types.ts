/** Shapes returned by the Codenexify HRMS API (/api/v1). Dates: DateOnly = "YYYY-MM-DD"; DateTime = ISO string. */

export type Me = {
  user: { id: number; fullName: string; email: string; roles: string; mustChangePassword: boolean };
  employee: {
    id: number; code: string; name: string; firstName: string; designation: string | null; department: string | null;
    branch: string | null; manager: string | null; dateOfJoining: string; status: string; isManager: boolean;
  } | null;
  organization: { id: number; code: string; name: string; status: string; brandColor: string | null };
  permissions: string[];
  features: string[];
  badges: { pendingApprovals: number; unreadNotifications: number; pendingProfileChanges: number };
};

export type Punch = { direction: 'In' | 'Out'; at: string };
export type AttendanceStatus = 'NotMarked' | 'Present' | 'HalfDay' | 'Absent' | 'Leave' | 'HalfDayLeave' | 'Holiday' | 'WeeklyOff';
export type Today = {
  date: string; isClockedIn: boolean; workedMinutes: number; status: AttendanceStatus; shiftName: string | null;
  shiftStart: string | null; shiftEnd: string | null; isWorkingDay: boolean; holidayName: string | null; punches: Punch[];
  /** Organization time zone's current UTC offset (330 = Asia/Kolkata). Older servers don't send it. */
  utcOffsetMinutes?: number;
};

export type LeaveBalance = {
  leaveTypeId: number; leaveType: string; code: string; isPaid: boolean; available: number; pending: number; used: number;
  accrued: number; opening: number; adjusted: number;
};
export type LeaveType = { id: number; name: string; code: string };
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
export type MyLeave = {
  id: number; leaveType: string; from: string; to: string; isHalfDay: boolean; session: string | null; days: number; reason: string;
  status: LeaveStatus; appliedAtUtc: string; decidedBy: string | null; decisionNotes: string | null;
};
export type LeaveRequest = MyLeave & { employeeId: number; employeeName: string; employeeCode: string; color: string };
export type OvertimeRequest = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; date: string; minutes: number; approvedMinutes: number | null;
  reason: string; status: string; decidedBy: string | null; decisionNotes: string | null;
};
/** An attendance correction (regularization) request. Times are "HH:mm"; current* show the day as it is now. */
export type Regularization = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; date: string; requestedStatus: 'Present' | 'HalfDay';
  inTime: string | null; outTime: string | null; reason: string; status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'; createdAtUtc: string;
  decidedBy: string | null; decisionNotes: string | null; currentStatus: AttendanceStatus | null; currentFirstIn: string | null; currentLastOut: string | null;
};
export type Approvals = { scope: 'mine' | 'all'; canSeeAll: boolean; leave: LeaveRequest[]; overtime: OvertimeRequest[]; regularizations?: Regularization[] };

export type PayslipRow = { id: number; year: number; month: number; netPay: number };
export type PayslipLine = { name: string; amount: number };
export type Payslip = {
  id: number; year: number; month: number; status: string; organization: string; daysInMonth: number; paidDays: number; lopDays: number;
  grossEarnings: number; totalDeductions: number; netPay: number; regime: string;
  earnings: PayslipLine[]; deductions: PayslipLine[]; employerContributions: PayslipLine[];
};

export type Notification = { id: number; title: string; message: string; link: string | null; isRead: boolean; createdAtUtc: string };
export type Notifications = { unread: number; items: Notification[]; page: number; totalPages: number };

export type Paged<T> = { items: T[]; page: number; pageSize: number; totalCount: number; totalPages: number };

export type DirectoryRow = { employeeId: number; name: string; designation: string | null; department: string | null; branch: string | null; workEmail: string; manager: string | null };
export type Celebration = { employeeId: number; name: string; designation: string | null; kind: 'Birthday' | 'WorkAnniversary'; date: string; years: number; isToday: boolean };

export type Poll = { options: { id: number; text: string; votes: number; percent: number }[]; totalVotes: number; myOptionId: number | null; closed: boolean; resultsVisible: boolean; closesAtUtc: string | null };
export type WallPost = {
  id: number; kind: 'Post' | 'Announcement' | 'Praise' | 'Poll'; authorUserId: number; authorName: string; title: string | null; body: string; badge: string | null;
  recipients: { employeeId: number; name: string }[]; isPinned: boolean; createdAtUtc: string; likeCount: number; commentCount: number; likedByMe: boolean;
  canDelete: boolean; commentsEnabled: boolean; poll: Poll | null; comments: { id: number; authorName: string; body: string; createdAtUtc: string }[];
};

export type Task = { id: number; title: string; details: string | null; dueOn: string | null; isDone: boolean; employeeId: number | null; employeeName: string | null; createdAtUtc: string };
export type Holiday = { id: number; date: string; name: string; isOptional: boolean; branch: string | null };
export type DeviceSession = { id: number; deviceName: string | null; platform: string | null; createdAtUtc: string; lastUsedAtUtc: string; isCurrent: boolean };

export type DaySummary = { present: number; halfDay: number; absent: number; onLeave: number; late: number; notMarked: number; off: number };
export type HrDashboard = {
  date: string; headcount: number | null; attendance: DaySummary | null; pendingLeave: number | null; pendingOvertime: number | null;
  onLeaveToday: { employeeId: number; employeeName: string; leaveType: string; color: string; from: string; to: string; isHalfDay: boolean }[];
};
export type EmployeeRow = {
  id: number; code: string; name: string; workEmail: string; department: string | null; designation: string | null; branch: string | null;
  manager: string | null; status: string; type: string; dateOfJoining: string; hasLogin: boolean;
};
export type EmployeeDetail = {
  id: number; code: string; name: string; workEmail: string; mobilePhone: string | null; personalEmail: string | null; gender: string | null;
  dateOfBirth: string | null; designation: string | null; department: string | null; branch: string | null; manager: { id: number; name: string } | null;
  type: string; status: string; dateOfJoining: string; probationEndDate: string | null; confirmationDate: string | null; dateOfExit: string | null;
  noticePeriodDays: number; hasLogin: boolean; panMasked: string | null; bankAccountLast4: string | null;
  emergencyContact: { name: string; relation: string | null; phone: string | null } | null; directReports: EmployeeRow[];
};
export type AttendanceRow = {
  employeeId: number; name: string; code: string; department: string | null; status: AttendanceStatus; firstIn: string | null; lastOut: string | null;
  workedMinutes: number; lateMinutes: number; overtimeMinutes: number; isRegularized: boolean; remarks: string | null;
};
export type HrAttendanceDay = { date: string; summary: DaySummary; rows: AttendanceRow[] };
export type Lookup = { id: number; name: string };
