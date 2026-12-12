/** Shapes returned by POST /admin/devices/report, and what the admin picked on the Devices page. */

export type ReportSection = 'requests' | 'suspicious' | 'activity' | 'watermark';

/** At most this many students per report (the server refuses more). */
export const REPORT_MAX_STUDENTS = 50;

export interface ReportSignals {
  os: string | null;
  platform: string | null;
  model: string | null;
  mobile: boolean | null;
  gpu: string | null;
  gpuVendor: string | null;
  screen: string | null;
  colorDepth: number | null;
  cores: number | null;
  memory: number | null;
  touch: number | null;
  tz: string | null;
}

export interface ReportBrowser {
  id: string;
  name: string;
  userAgent: string | null;
  lastIp: string | null;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface ReportDevice {
  id: string;
  status: 'ACTIVE' | 'REPLACED' | 'RESET' | string;
  label: string;
  kind: string;
  category: string;
  signals: ReportSignals | null;
  createdAt: string;
  lastSeenAt: string;
  endedAt: string | null;
  endReason: string | null;
  browsers: ReportBrowser[];
}

export interface ReportAttempt {
  id: string;
  outcome: string;
  reason: string | null;
  matchScore: number | null;
  label: string | null;
  kind: string | null;
  browserName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  student?: { id: string; fullName: string; email: string };
}

export interface ReportRequest {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  label: string;
  kind: string;
  category: string;
  browserName: string | null;
  note: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  hasKey: boolean;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  requestedSignals: ReportSignals | null;
  currentDevice: { id: string; label: string; kind: string; status: string; signals: ReportSignals | null; createdAt: string; lastSeenAt: string } | null;
  similarity: { score: number; hardMismatch: string | null } | null;
  reviewedBy: { id: string; fullName: string | null; email: string | null } | null;
}

export interface ReportStudent {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  parentPhoneNumber: string | null;
  role: string;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  deviceId: string | null;
  educationLevel: string;
  [academic: string]: unknown;
  devices: ReportDevice[];
  attempts: ReportAttempt[];
  attemptCounts: Record<string, number>;
  attemptsTotal: number;
  history: { id: string; action: string; deviceFingerprint: string; ipAddress: string | null; browser: string | null; createdAt: string }[];
  risk: { score: number; level: 'high' | 'medium' | 'low'; reasons: { code: string; count?: number }[] };
  tampers: { video: string | null; count: number; kind: string | null; at: string | null; startedAt: string }[];
  requests: ReportRequest[];
}

export interface ReportData {
  generatedAt: string;
  generatedBy: { id: string; fullName: string; email: string } | null;
  limits: { attempts: number; history: number; tampers: number };
  students: ReportStudent[];
}

/** What the admin exported: the tab, its filter in words, and the items picked there. */
export interface ReportSelection {
  section: ReportSection;
  /** e.g. "Status: Approved", "Filter: Blocked · Search: “ahmed”", "Watermark code: 4F9A2C1B". */
  filter?: string;
  studentIds: string[];
  requestIds: string[];
  /** Sign-in activity: the rows picked, shown at the top of each student's section. */
  attempts: ReportAttempt[];
  /** How many items were picked (requests, students or sign-ins). */
  itemCount: number;
}
