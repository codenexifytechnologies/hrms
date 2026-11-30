/** Response shapes of the phase-3 HR operations API (src/Codenexify.HRMS.Web/Controllers/Api/HrPhase3ApiControllers.cs). */
import type { ExpenseClaimRow, ExpenseItemView, Lookup, SurveyRow, TravelDetail } from './selfServiceTypes';

export type HrExpenseClaim = { claim: ExpenseClaimRow; items: ExpenseItemView[]; mode: 'finance' };
export type HrTrip = TravelDetail & { canBook: boolean };

export type SelfiePunch = { punchId: number; localTime: string; employeeId: number; employeeName: string; employeeCode: string; direction: 'In' | 'Out' };
export type SelfieDay = { date: string; punches: SelfiePunch[] };

export type FeedbackThreadRow = { id: number; category: string; subject: string; status: 'Open' | 'Answered' | 'Closed'; createdOn: string; messages: number; awaitingHr: boolean };
export type FeedbackThread = {
  id: number; category: string; subject: string; status: FeedbackThreadRow['status']; createdOn: string;
  messages: { fromHr: boolean; author: string; body: string; sentOn: string }[];
};

export type SurveyResults = {
  survey: SurveyRow; visible: boolean; minResponses: number; eligibleCount: number;
  questions: { questionId: number; text: string; type: string; answered: number; average: number | null; enps: number | null; distribution: { label: string; count: number }[]; comments: string[] }[] | null;
  outline: { text: string; type: string; options: string[]; required: boolean }[];
};

export type AssetStatus = 'Available' | 'Assigned' | 'UnderRepair' | 'Retired' | 'Lost';
export type AssetCondition = 'New' | 'Good' | 'Fair' | 'Damaged';
export type AssetRow = {
  id: number; assetTag: string; name: string; category: string; serialNumber: string | null; status: AssetStatus; condition: AssetCondition;
  employeeId: number | null; employeeName: string | null; assignedOn: string | null; warrantyUntil: string | null; acknowledged: boolean;
};
export type AssetDetail = {
  id: number; row: AssetRow | null; people: Lookup[];
  asset: { assetTag: string; name: string; category: string; serialNumber: string | null; description: string | null; purchaseDate: string | null; purchaseCost: number | null; warrantyUntil: string | null; condition: AssetCondition };
  history: { assignmentId: number; employeeName: string; assignedOn: string; returnedOn: string | null; conditionOut: AssetCondition; conditionIn: AssetCondition | null; assignedBy: string; returnedTo: string | null; acknowledgedAtUtc: string | null; notes: string | null }[];
};

export type OnboardingPlanRow = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; dateOfJoining: string; templateName: string; status: string; total: number; done: number; overdue: number;
};
export type OnboardingCandidate = { employeeId: number; name: string; code: string; dateOfJoining: string; department: string | null };

export type ExitStatus = 'Pending' | 'Approved' | 'Rejected' | 'Withdrawn' | 'Completed';
export type ExitRow = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; department: string | null; type: string; status: ExitStatus;
  requestedOn: string; lastWorkingDay: string; checklistDone: number; checklistTotal: number; byEmployee: boolean;
};
export type ExitDetail = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; department: string | null; designation: string | null; dateOfJoining: string;
  type: string; reason: string; initiatedByEmployee: boolean; requestedOn: string; requestedLastWorkingDay: string; approvedLastWorkingDay: string | null;
  status: ExitStatus; decidedBy: string | null; decidedAtUtc: string | null; decisionNotes: string | null; exitInterviewNotes: string | null; completedAtUtc: string | null;
  checklist: { id: number; title: string; owner: string; isCompleted: boolean; completedBy: string | null; completedAtUtc: string | null }[];
};

export type PayrollRunRow = {
  id: number; year: number; month: number; status: 'Draft' | 'Processed' | 'Finalized' | 'Paid'; employees: number; gross: number; deductions: number; net: number;
  employerCost: number; finalizedAtUtc: string | null; paidOn: string | null;
};
export type PayrollLine = {
  id: number; employeeId: number; name: string; code: string; department: string | null; paidDays: number; lopDays: number; lopOverride: number | null;
  gross: number; deductions: number; net: number; employerCost: number; onHold: boolean; holdReason: string | null; warnings: string | null; tds: number;
};

export type OrgNode = { id: number; name: string; code: string; designation: string | null; department: string | null; reports: OrgNode[] };
export type Analytics = {
  headcount: number; joiners12M: number; leavers12M: number; attritionPercent: number; attendanceRate30D: number | null; averageTenureYears: number;
  trend: { label: string; headcount: number; joiners: number; leavers: number }[];
  byDepartment: { label: string; count: number }[]; byGender: { label: string; count: number }[]; byTenure: { label: string; count: number }[];
  byAge: { label: string; count: number }[]; unknownAge: number;
};
