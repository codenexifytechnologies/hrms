/** Response shapes of the phase-1 self-service API (src/Codenexify.HRMS.Web/Controllers/Api/SelfServicePhase1ApiControllers.cs). */

export type Lookup = { id: number; name: string };

// ---------------------------------------------------------------- leaderboard
export type Badge = { name: string; icon: string; description: string };
export type AttendanceScore = {
  employeeId: number; name: string; code: string; department: string | null; points: number; onTimeDays: number; lateDays: number;
  absentDays: number; streak: number; badges: Badge[];
};
export type Leaderboard = { year: number; month: number; mine: AttendanceScore | null; top: AttendanceScore[] };

// ---------------------------------------------------------------- tax
export type TaxRegime = 'Old' | 'New';
export type Declaration = {
  regime: TaxRegime; section80C: number; section80D: number; section80CCD1B: number; homeLoanInterest: number; otherDeductions: number;
  monthlyRentPaid: number; metroCity: boolean; previousEmployerIncome: number; previousEmployerTds: number;
};
export type TaxEstimate = {
  regime: TaxRegime; annualGross: number; deductions: number;
  computation: { taxableIncome: number; slabTax: number; rebate: number; surcharge: number; cess: number; totalTax: number };
};
export type TaxInfo = {
  financialYear: number; status: 'Draft' | 'Submitted' | 'Approved' | null; reviewedBy: string | null; declaration: Declaration;
  estimates: TaxEstimate[]; form16Years: number[];
};

// ---------------------------------------------------------------- expenses
export type ExpenseStatus = 'Submitted' | 'ManagerApproved' | 'Approved' | 'Rejected' | 'Paid' | 'Cancelled';
export type ExpenseCategory = { id: number; name: string; maxPerItem: number | null; receiptRequired: boolean; isActive: boolean };
export type ExpenseClaimRow = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; title: string; submittedAtUtc: string; total: number;
  status: ExpenseStatus; managerDecisionBy: string | null; decidedBy: string | null; decisionNotes: string | null; payout: string | null;
  paidOn: string | null; paymentReference: string | null; itemCount: number;
};
export type ExpenseItemView = { id: number; category: string; date: string; description: string; amount: number; hasReceipt: boolean; receiptFileName: string | null };
export type ExpenseHome = { categories: ExpenseCategory[]; mine: ExpenseClaimRow[]; toReview: ExpenseClaimRow[] };
export type ExpenseClaimView = { claim: ExpenseClaimRow; items: ExpenseItemView[]; mode: 'mine' | 'manager' };

// ---------------------------------------------------------------- benefits
export type Dependent = { name: string; relation: string; dateOfBirth: string | null };
export type MyBenefit = {
  planId: number; name: string; category: string; description: string | null; provider: string | null; policyNumber: string | null;
  coverageAmount: number | null; policyRenewsOn: string | null; employeeContributionPerMonth: number; dependentContributionPerMonth: number;
  allowancePerMonth: number; enrollmentMode: 'Automatic' | 'OptIn'; coversDependents: boolean; maxDependents: number;
  enrollmentOpensOn: string | null; enrollmentClosesOn: string | null; hasDocument: boolean;
  enrollment: { id: number; status: 'Active' | 'Ended'; startsOn: string; endsOn: string | null; enrolledBy: string; dependents: Dependent[] } | null;
  canJoin: boolean; canLeave: boolean; canEditDependents: boolean; note: string | null; monthlyDeduction: number;
};

// ---------------------------------------------------------------- reviews
export type ReviewStatus = 'SelfReview' | 'ManagerReview' | 'Submitted' | 'Released' | 'Acknowledged';
export type ReviewRow = {
  id: number; cycleId: number; cycleName: string; cycleStatus: string; employeeId: number; employeeName: string; employeeCode: string;
  reviewerName: string | null; status: ReviewStatus; rating: number | null; selfDue: string; managerDue: string;
};
export type ReviewQuestion = { id: number; text: string; type: 'Rating' | 'Text'; audience: 'Both' | 'SelfOnly' | 'ManagerOnly'; required: boolean };
export type ReviewAnswer = { questionId: number; rating: number | null; text: string | null };
export type FeedbackRow = {
  id: number; authorId: number; authorName: string; aboutId: number; aboutName: string; tone: 'Appreciation' | 'Suggestion';
  visibility: 'Private' | 'PersonAndManagers' | 'ManagersOnly'; body: string; atUtc: string; question: string | null;
};
export type GoalRow = {
  id: number; title: string; level: 'Company' | 'Department' | 'Individual'; ownerEmployeeId: number | null; ownerName: string | null;
  departmentName: string | null; startsOn: string; dueOn: string; status: GoalStatus; progress: number; parentGoalId: number | null;
  parentTitle: string | null; keyResults: number;
};
export type ReviewDetail = {
  id: number; status: ReviewStatus;
  cycle: { id: number; name: string; periodStart: string; periodEnd: string; selfReviewDue: string; managerReviewDue: string; status: string };
  employeeName: string; reviewerName: string | null; labels: string[]; rating: number | null; adjustmentNote: string | null;
  employeeComment: string | null; acknowledgedAtUtc: string | null; questions: ReviewQuestion[]; selfAnswers: ReviewAnswer[]; managerAnswers: ReviewAnswer[];
  goals: GoalRow[]; feedback: FeedbackRow[]; values: { value: string; icon: string; count: number }[];
  isEmployee: boolean; isReviewer: boolean; canEditSelf: boolean; canEditManager: boolean; showSelf: boolean; showManager: boolean; canAcknowledge: boolean;
};

// ---------------------------------------------------------------- feedback hub
export type FeedbackAsk = {
  recipientRowId: number; requestId: number; requestedById: number; requestedByName: string; aboutId: number; aboutName: string;
  question: string; dueOn: string | null; atUtc: string;
};
export type FeedbackRequestView = {
  id: number; aboutId: number; aboutName: string; question: string; dueOn: string | null; atUtc: string;
  recipients: { name: string; status: 'Pending' | 'Answered' | 'Declined' }[];
};
export type FeedbackHub = {
  me: number; received: FeedbackRow[]; given: FeedbackRow[]; aboutTeam: FeedbackRow[]; toAnswer: FeedbackAsk[]; myRequests: FeedbackRequestView[];
  team: Lookup[]; colleagues: Lookup[];
};

// ---------------------------------------------------------------- one-on-ones
export type MeetingStatus = 'Scheduled' | 'Completed' | 'Cancelled';
export type OneOnOneRow = {
  id: number; managerId: number; managerName: string; employeeId: number; employeeName: string; onDate: string; startsAt: string;
  durationMinutes: number; repeat: string; status: MeetingStatus; openItems: number;
};
export type MeetingItem = {
  id: number; kind: 'Agenda' | 'Action'; text: string; addedByName: string; ownerName: string | null; ownerId: number | null; dueOn: string | null;
  isDone: boolean; meetingDate: string;
};
export type OneOnOneDetail = {
  id: number; managerId: number; employeeId: number; managerName: string; employeeName: string; iAmManager: boolean; onDate: string; startsAt: string;
  durationMinutes: number; repeat: string; status: MeetingStatus; isOpen: boolean; sharedNotes: string | null; myPrivateNotes: string | null;
  agenda: MeetingItem[]; actions: MeetingItem[]; carriedOver: MeetingItem[]; previousId: number | null; nextId: number | null;
};

// ---------------------------------------------------------------- skills & values
export type SkillLine = {
  skillId: number; skill: string; category: string; selfLevel: number | null; managerLevel: number | null; managerNote: string | null;
  assessedBy: string | null; required: number | null; effective: number | null; gap: number;
};
export type SkillProfile = { employeeId: number; employeeName: string; designation: string | null; lines: SkillLine[]; canAssess: boolean; isSelf: boolean };
export type SkillRow = { id: number; name: string; category: string; description: string | null; isActive: boolean; people: number };
export type SkillsHome = { levels: string[]; profile: SkillProfile | null; catalog: SkillRow[]; team: Lookup[] };
export type CoreValue = { id: number; name: string; description: string | null; icon: string; sortOrder: number; isActive: boolean; recentShoutouts: number };
export type Shoutout = { id: number; valueId: number; valueName: string; valueIcon: string; fromId: number; fromName: string; toId: number; toName: string; message: string; atUtc: string };
export type ValuesHome = { me: number | null; isHr: boolean; values: CoreValue[]; top: { employeeId: number; name: string; count: number }[]; feed: Shoutout[]; colleagues: Lookup[] };

// ---------------------------------------------------------------- goals
export type GoalStatus = 'NotStarted' | 'OnTrack' | 'AtRisk' | 'OffTrack' | 'Completed' | 'Cancelled';
export type GoalList = { tab: 'mine' | 'team' | 'company' | 'all'; fy: number; hasTeam: boolean; isHr: boolean; hasEmployee: boolean; goals: GoalRow[] };
export type KeyResult = { id: number; title: string; type: 'Number' | 'Percentage' | 'Currency' | 'Milestone'; startValue: number; targetValue: number; currentValue: number; unit: string | null; progress: number };
export type GoalDetail = {
  id: number; title: string; description: string | null; level: GoalRow['level']; ownerId: number | null; ownerName: string | null;
  departmentId: number | null; departmentName: string | null; parentGoalId: number | null; startsOn: string; dueOn: string; status: GoalStatus;
  progress: number; createdByName: string; canEdit: boolean; parent: GoalRow | null; children: GoalRow[]; keyResults: KeyResult[];
  checkIns: { id: number; progress: number; status: GoalStatus; note: string | null; byName: string; atUtc: string }[];
};
export type GoalForm = { parents: GoalRow[]; departments: Lookup[]; owners: Lookup[]; me: number | null; isHr: boolean; defaultStart: string; defaultDue: string };

// ---------------------------------------------------------------- onboarding, letters, travel, assets
export type OnboardingAssignee = 'Hr' | 'Manager' | 'Buddy' | 'Employee';
export type MyOnboardingTask = {
  taskId: number; planId: number; for: string; forMe: boolean; title: string; description: string | null; assignee: OnboardingAssignee; dueOn: string; overdue: boolean;
};
export type OnboardingPlan = {
  id: number; employeeId: number; employeeName: string; employeeCode: string; dateOfJoining: string; templateName: string; status: string;
  manager: string | null; buddy: string | null;
  tasks: { id: number; title: string; description: string | null; assignee: OnboardingAssignee; dueOn: string; completedAtUtc: string | null; completedBy: string | null; note: string | null; canComplete: boolean }[];
};
export type SignatureStatus = 'Pending' | 'Signed' | 'Declined' | 'Cancelled';
export type SignatureRow = {
  id: number; letterId: number; letterNumber: string; subject: string; employeeId: number; employeeName: string; status: SignatureStatus;
  requestedAtUtc: string; requestedBy: string; signedAtUtc: string | null; signedDocumentId: number | null;
};
export type SignatureDetail = {
  id: number; status: SignatureStatus; letterNumber: string; subject: string; bodyHtml: string; employeeName: string; requestedBy: string;
  message: string | null; textChanged: boolean; codeSent: boolean; maskedEmail: string | null; otpExpiresAtUtc: string | null;
  signedName: string | null; signedAtUtc: string | null; declineReason: string | null; signedDocumentId: number | null;
};
export type TravelMode = 'Flight' | 'Train' | 'Bus' | 'Cab' | 'OwnVehicle' | 'Other';
export type TravelStatus = 'Submitted' | 'Approved' | 'Booked' | 'Completed' | 'Rejected' | 'Cancelled';
export type TravelRow = {
  id: number; employeeId: number; employeeName: string; purpose: string; fromCity: string; toCity: string; departOn: string; returnOn: string | null;
  mode: TravelMode; status: TravelStatus; estimatedCost: number | null; advanceRequested: number | null; advancePaid: number | null; hasTicket: boolean;
};
export type TravelDetail = TravelRow & {
  employeeCode: string; needsAccommodation: boolean; notes: string | null; approver: string | null; decidedBy: string | null; decidedAtUtc: string | null;
  decisionNote: string | null; bookingDetails: string | null; bookedCost: number | null; bookedBy: string | null; bookedAtUtc: string | null;
  ticketFileName: string | null; advancePaidOn: string | null; canDecide: boolean; canCancel: boolean;
};
export type MyAsset = { assignmentId: number; assetTag: string; name: string; category: string; serialNumber: string | null; assignedOn: string; condition: string; acknowledged: boolean };

// ---------------------------------------------------------------- surveys & anonymous feedback
export type SurveyRow = {
  id: number; title: string; kind: 'Pulse' | 'Survey' | 'Exit'; isAnonymous: boolean; status: string; department: string | null;
  openedAtUtc: string | null; closesAtUtc: string | null; responseCount: number; questionCount: number;
};
export type SurveyQuestion = { id: number; text: string; type: 'Rating' | 'Choice' | 'Text' | 'Enps'; required: boolean; options: string[] };
export type SurveyToTake = { id: number; title: string; description: string | null; kind: SurveyRow['kind']; isAnonymous: boolean; closesAtUtc: string | null; questions: SurveyQuestion[] };
export type AnonymousThread = {
  category: string; subject: string; status: 'Open' | 'Answered' | 'Closed'; createdOn: string;
  messages: { fromHr: boolean; author: string; body: string; sentOn: string }[];
};
