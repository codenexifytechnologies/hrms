/** Response shapes of the phase-2 API (src/Codenexify.HRMS.Web/Controllers/Api/ManagerPhase2ApiControllers.cs). */
import type { Lookup } from './selfServiceTypes';

// ---------------------------------------------------------------- promotions
export type PromotionStatus = 'Proposed' | 'Approved' | 'Applied' | 'Rejected' | 'Withdrawn';
export type PromotionRow = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; fromTitle: string | null; toTitle: string | null;
  currentGross: number | null; proposedGross: number | null; effectiveOn: string; status: PromotionStatus; proposedBy: string; applyError: string | null;
  raisePercent: number | null;
};
export type PromotionList = { isHr: boolean; canPropose: boolean; promotions: PromotionRow[] };
export type PromotionForm = { people: Lookup[]; designations: Lookup[]; defaultEffectiveOn: string; reviews: { id: number; name: string; rating: number | null }[] };
export type PromotionDetail = {
  row: PromotionRow; justification: string; decidedByName: string | null; decidedAtUtc: string | null; decisionNote: string | null; appliedAtUtc: string | null;
  reviewName: string | null; reviewRating: number | null; canDecide: boolean; canWithdraw: boolean; canRetry: boolean; isHr: boolean;
};
export type PromotionInput = {
  employeeId: number; toDesignationId: number | null; proposedAnnualGross: number | null; effectiveOn: string; justification: string; performanceReviewId: number | null;
};

// ---------------------------------------------------------------- improvement plans
export type PipStatus = 'Draft' | 'Active' | 'Passed' | 'NotPassed' | 'Cancelled';
export type PipProgress = 'OnTrack' | 'SomeConcerns' | 'OffTrack';
export type PipObjectiveStatus = 'Open' | 'Met' | 'NotMet';
export type PipRow = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; managerName: string | null; startsOn: string; endsOn: string;
  status: PipStatus; objectives: number; met: number;
};
export type PipList = { isHr: boolean; canCreate: boolean; mine: PipRow[]; team: PipRow[]; minDays: number; maxDays: number };
export type PipDetail = {
  id: number; employeeId: number; employeeName: string; managerName: string | null; createdByName: string; startsOn: string; endsOn: string;
  concerns: string; support: string | null; status: PipStatus; extensions: number; maxExtensions: number; startedAtUtc: string | null;
  acknowledgedAtUtc: string | null; employeeComment: string | null; outcomeNote: string | null; closedByName: string | null; closedAtUtc: string | null;
  objectives: { id: number; description: string; measure: string; status: PipObjectiveStatus }[];
  checkIns: { id: number; onDate: string; progress: PipProgress; note: string; byName: string; atUtc: string }[];
  isEmployee: boolean; canManage: boolean; isHr: boolean; canEditDraft: boolean; canAcknowledge: boolean;
};
export type PipInput = {
  employeeId: number; startsOn: string; endsOn: string; concerns: string; support: string | null;
  objectives: { description: string | null; measure: string | null }[];
};

// ---------------------------------------------------------------- salary revisions
export type CompensationCycleStatus = 'Draft' | 'Planning' | 'Review' | 'Approved' | 'Closed';
export type CompensationCycleRow = { id: number; name: string; effectiveOn: string; status: CompensationCycleStatus; people: number; budget: number; planned: number };
export type CompensationLine = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; department: string | null; plannerId: number | null; plannerName: string | null;
  currentGross: number; rating: number | null; percent: number | null; newGross: number | null; note: string | null; outsideGuideline: boolean;
  applyError: string | null; applied: boolean; increase: number;
};
export type CompensationCycle = {
  id: number; name: string; effectiveOn: string; budgetPercent: number; planningDueOn: string | null; status: CompensationCycleStatus; reviewCycleName: string | null;
  guidelines: { rating: number; minPercent: number; maxPercent: number }[]; budget: number; planned: number; remaining: number; pending: number;
  outsideGuidelines: number; lines: CompensationLine[]; canEdit: boolean;
};

// ---------------------------------------------------------------- profile corrections
export type MaritalStatus = 'Single' | 'Married' | 'Divorced' | 'Widowed';
export type ProfileFields = {
  mobilePhone: string | null; personalEmail: string | null; currentAddress: string | null; permanentAddress: string | null; maritalStatus: MaritalStatus | null;
  bloodGroup: string | null; emergencyContactName: string | null; emergencyContactRelation: string | null; emergencyContactPhone: string | null; note?: string | null;
};
export type ProfileChangeStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
export type ProfileChangeRow = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; status: ProfileChangeStatus; requestedAtUtc: string;
  changes: { field: string; label: string; from: string | null; to: string | null }[]; note: string | null; decidedBy: string | null;
  decidedAtUtc: string | null; decisionNotes: string | null;
};
export type ProfileHome = { current: ProfileFields | null; history: ProfileChangeRow[] };
