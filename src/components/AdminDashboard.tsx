import toast from 'react-hot-toast';
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Database,
  User,
  ShieldAlert,
  KeyRound,
  RotateCcw,
  Shield,
  BookOpen,
  GraduationCap,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Copy,
  Check,
  Trash2,
  Sparkles,
  Search,
  Key,
  Plus,
  Download,
  Settings,
  Printer,
  Lock,
  Pencil,
  Eye,
  UserPlus,
  UserCog,
  FileCheck2,
  ClipboardList,
  BellRing,
  ChevronRight,
  Activity,
} from 'lucide-react';
import { ActionsMenu } from './common/ActionsMenu';
import { useAdminAttention } from '../lib/adminAttention';
import { api } from '../lib/api';
import type { Profile, UserListItem, ActivationCode, Course, CourseInstructor } from '../lib/types';
import { Badge, EmptyState, Skeleton, Spinner } from './ui';
import { Modal } from './Modal';
import { SearchBox, CreateCourseModal } from './InstructorDashboard';
import { useAuth } from '../lib/authContext';
import { Link, useRouter } from '../lib/router';
import { useTranslation } from 'react-i18next';
import { useConfirm, ConfirmDialog } from '../hooks/useConfirm';

// --- Shared CSV Utility ---
const CSV_BOM = '\uFEFF'; // UTF-8 BOM so Excel reads Arabic correctly

function csvEscapeValue(value: any): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  // If the string looks like a phone number (digits only, 8+ chars), wrap as ="..." to prevent scientific notation
  if (/^\d{8,}$/.test(str)) return `="${str}"`;
  // If value contains comma, quote, or newline, wrap in quotes and escape inner quotes
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function formatEducationLevel(level: string): string {
  const map: Record<string, string> = {
    HIGH_SCHOOL: 'High School',
    UNIVERSITY: 'University',
  };
  return map[level] || level || '';
}

function getAbbreviation(text: string | null | undefined): string {
  if (!text) return '';
  const isArabic = /[\u0600-\u06FF]/.test(text);
  if (isArabic) {
    const words = text.trim().split(/\s+/);
    if (['كلية', 'جامعة', 'قسم', 'برنامج', 'معهد', 'أكاديمية'].includes(words[0])) {
      return words.slice(1, 3).join(' ');
    }
    return words.slice(0, 2).join(' ');
  }
  
  const ignore = ['of', 'and', 'the', 'for', 'in', '&'];
  const words = text.trim().split(/\s+/).filter(w => !ignore.includes(w.toLowerCase()));
  if (words.length === 1) {
    return text.substring(0, 3).toUpperCase() + (text.length > 3 ? '.' : '');
  }
  return words.map(w => w[0].toUpperCase()).join('');
}

// function formatRole(role: string): string {
//   const map: Record<string, string> = {
//     STUDENT: 'Student',
//     INSTRUCTOR: 'Instructor',
//     ADMIN: 'Admin',
//   };
//   return map[role] || role || '';
// }

function formatCodeStatus(status: string): string {
  const map: Record<string, string> = {
    AVAILABLE: 'Available',
    REDEEMED: 'Redeemed',
    REVOKED: 'Revoked',
  };
  return map[status] || status || '';
}

function getArabicLabel(val: string | null | undefined): string {
  if (!val) return '';
  const map: Record<string, string> = {
    HIGH_SCHOOL: 'ثانوي',
    UNIVERSITY: 'جامعي',
    STUDENT: 'طالب',
    INSTRUCTOR: 'معلم',
    ADMIN: 'مدير',
    TRADITIONAL: 'عام',
    BACCALAUREATE: 'الباكلوريا',
    ONLINE: 'أونلاين',
    CENTER: 'سنتر',
    ARABIC: 'عربي',
    ENGLISH: 'إنجليزي',
    GRADE_1: 'الصف الأول',
    GRADE_2: 'الصف الثاني',
    GRADE_3: 'الصف الثالث',
    SCIENCE: 'علمي',
    SCIENCE_BIOLOGY: 'علمي علوم',
    SCIENCE_MATH: 'علمي رياضة',
    LITERARY: 'أدبي',
    MEDICINE_AND_LIFE_SCIENCES: 'طب وعلوم حياة',
    ENGINEERING_AND_COMPUTER_SCIENCE: 'هندسة وحاسبات',
    BUSINESS: 'إدارة أعمال',
    ARTS_AND_HUMANITIES: 'فنون وإنسانيات',
  };
  return map[val] || val;
}

function downloadCsv(headers: string[], rows: any[][], filename: string) {
  const headerLine = headers.map(h => csvEscapeValue(h)).join(',');
  const dataLines = rows.map(row => row.map(v => csvEscapeValue(v)).join(','));
  const csvContent = CSV_BOM + [headerLine, ...dataLines].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
}

function printTable(allHeaders: string[], allRows: any[][], title: string) {
  const win = window.open('', '_blank');
  if (!win) {
    alert('Please allow popups to print');
    return;
  }
  
  // Smart filtering: only keep columns that have at least one non-empty value
  const colHasData = allHeaders.map((_, colIndex) => {
    return allRows.some(row => {
      const val = row[colIndex];
      return val !== null && val !== undefined && val !== '';
    });
  });

  const headers = allHeaders.filter((_, i) => colHasData[i]);
  const rows = allRows.map(row => row.filter((_, i) => colHasData[i]));

  const html = `
    <html dir="rtl" lang="ar">
      <head>
        <title>${title}</title>
        <style>
          body { font-family: Tahoma, Geneva, Verdana, sans-serif; padding: 20px; }
          h1 { text-align: center; color: #333; margin-bottom: 15px; font-size: 16px; }
          table { width: 100%; border-collapse: collapse; font-size: 9px; }
          th, td { border: 1px solid #777; padding: 4px 2px; text-align: right; word-break: break-word; }
          th { background-color: #eee; color: #000; font-weight: bold; }
          tr { page-break-inside: avoid; }
          @media print {
            @page { size: A4 landscape; margin: 0.5cm; }
            body { padding: 0; }
            table { font-size: 8px; }
          }
        </style>
      </head>
      <body>
        <h1>${title}</h1>
        <table>
          <thead>
            <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${rows.map(row => `<tr>${row.map(cell => `<td>${cell || ''}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
        <script>
          window.onload = () => { setTimeout(() => window.print(), 200); };
        </script>
      </body>
    </html>
  `;
  win.document.write(html);
  win.document.close();
}

export function AdminDashboard() {
  const { t } = useTranslation();
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: async () => (await api.get('/admin/stats')).data as {
      totalStudents: number;
      totalInstructors: number;
      totalCourses: number;
      publishedCourses: number;
      totalCodesGenerated: number;
      totalCodesRedeemed: number;
    },
  });
  const { data: attention, isLoading: attentionLoading } = useAdminAttention(true);
  const openSearch = () => window.dispatchEvent(new Event('ecamp:open-search'));

  // Work waiting for an admin, most urgent first. Only items with something to do are shown.
  const todo = [
    { key: 'pendingRegistrations', to: '/admin/pending-users', icon: <UserPlus className="w-5 h-5" />, tone: 'accent' },
    { key: 'profileRequests', to: '/admin/profile-requests', icon: <UserCog className="w-5 h-5" />, tone: 'accent' },
    { key: 'quizAnswersToReview', to: '/admin/quiz-review', icon: <FileCheck2 className="w-5 h-5" />, tone: 'warning' },
    { key: 'examsToGrade', to: '/instructor/grading', icon: <ClipboardList className="w-5 h-5" />, tone: 'warning' },
    { key: 'deviceRequests', to: '/admin/device-logs', icon: <Smartphone className="w-5 h-5" />, tone: 'accent' },
    { key: 'failedNotifications', to: '/admin/audit-logs', icon: <BellRing className="w-5 h-5" />, tone: 'error' },
  ] as const;
  const pendingTodo = todo.filter((item) => (attention?.[item.key] ?? 0) > 0);
  const toneClass = {
    accent: 'bg-accent-500/10 text-accent-700 dark:text-accent-300',
    warning: 'bg-warning-500/10 text-warning-700 dark:text-warning-300',
    error: 'bg-error-500/10 text-error-600 dark:text-error-300',
  } as const;

  const quick = [
    { to: '/admin/courses', label: t('admin.overview.quick.createCourse'), icon: <Plus className="w-4 h-4" /> },
    { to: '/admin/codes', label: t('admin.overview.quick.generateCodes'), icon: <KeyRound className="w-4 h-4" /> },
    { to: '/admin/users', label: t('admin.overview.quick.manageUsers'), icon: <Users className="w-4 h-4" /> },
    { to: '/admin/audit-logs', label: t('admin.overview.quick.export'), icon: <Database className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm text-theme-muted">{t('roles.ADMIN')}</p>
          <h1 className="text-3xl font-display font-bold text-theme-text mt-1">{t('admin.overview.title')}</h1>
        </div>
        <button
          type="button"
          onClick={openSearch}
          className="w-full sm:w-80 flex items-center gap-2 rounded-xl border border-theme-border bg-theme-card px-4 py-2.5 text-sm text-theme-muted hover:text-theme-text hover:border-accent-500/40 transition-colors"
        >
          <Search className="w-4 h-4" />
          <span className="flex-1 text-start">{t('admin.overview.searchHint')}</span>
          <kbd className="hidden sm:inline text-[10px] font-semibold rounded border border-theme-border px-1.5 py-0.5" dir="ltr">Ctrl K</kbd>
        </button>
      </div>

      {/* Needs attention */}
      <section aria-labelledby="needs-attention">
        <h2 id="needs-attention" className="text-lg font-display font-bold text-theme-text mb-3">{t('admin.overview.needsAttention')}</h2>
        {attentionLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
        ) : pendingTodo.length === 0 ? (
          <div className="glass rounded-2xl p-5 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-secondary-500/10 text-secondary-600 dark:text-secondary-300 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-theme-text">{t('admin.overview.allClear')}</p>
              <p className="text-sm text-theme-muted">{t('admin.overview.allClearDesc')}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingTodo.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                className="glass rounded-2xl p-4 flex items-center gap-4 hover:border-accent-500/40 transition-colors group"
              >
                <div className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${toneClass[item.tone]}`}>{item.icon}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-2xl font-bold text-theme-text leading-tight">{attention?.[item.key]}</p>
                  <p className="text-sm text-theme-muted truncate">{t(`admin.overview.todo.${item.key}`, { count: attention?.[item.key] ?? 0 })}</p>
                </div>
                <span className="text-sm font-semibold text-accent-700 dark:text-accent-300 inline-flex items-center gap-1 shrink-0">
                  {t('admin.overview.review')}
                  <ChevronRight className="w-4 h-4 rtl:rotate-180 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-transform" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Platform at a glance */}
      <section aria-labelledby="at-a-glance">
        <h2 id="at-a-glance" className="text-lg font-display font-bold text-theme-text mb-3">{t('admin.overview.atAGlance')}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <AdminKpi icon={<Users className="w-5 h-5" />} label={t('admin.overview.kpi.students')} value={stats?.totalStudents ?? 0} color="text-accent-700 dark:text-accent-300" bg="bg-accent-500/10" loading={statsLoading} />
          <AdminKpi icon={<Activity className="w-5 h-5" />} label={t('admin.overview.kpi.active7d')} value={attention?.activeStudents7d ?? 0} color="text-secondary-700 dark:text-secondary-300" bg="bg-secondary-500/10" loading={attentionLoading} />
          <AdminKpi icon={<UserPlus className="w-5 h-5" />} label={t('admin.overview.kpi.new7d')} value={attention?.newStudents7d ?? 0} color="text-secondary-700 dark:text-secondary-300" bg="bg-secondary-500/10" loading={attentionLoading} />
          <AdminKpi icon={<GraduationCap className="w-5 h-5" />} label={t('admin.overview.kpi.instructors')} value={stats?.totalInstructors ?? 0} color="text-blue-700 dark:text-blue-300" bg="bg-blue-500/10" loading={statsLoading} />
          <AdminKpi
            icon={<BookOpen className="w-5 h-5" />}
            label={t('admin.overview.kpi.courses', { drafts: attention?.draftCourses ?? 0 })}
            value={stats ? `${stats.publishedCourses}/${stats.totalCourses}` : '0'}
            color="text-gold-700 dark:text-gold-300"
            bg="bg-gold-500/10"
            loading={statsLoading}
          />
          <AdminKpi
            icon={<KeyRound className="w-5 h-5" />}
            label={t('admin.overview.kpi.codes', { unused: attention?.unusedCodes ?? 0 })}
            value={stats ? `${stats.totalCodesRedeemed}/${stats.totalCodesGenerated}` : '0'}
            color="text-warning-700 dark:text-warning-300"
            bg="bg-warning-500/10"
            loading={statsLoading}
          />
        </div>
      </section>

      {/* Quick actions */}
      <section aria-labelledby="quick-actions">
        <h2 id="quick-actions" className="text-lg font-display font-bold text-theme-text mb-3">{t('admin.overview.quickActions')}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {quick.map((q) => (
            <Link key={q.to} to={q.to} className="btn-secondary justify-start !py-3">
              {q.icon}
              <span className="truncate">{q.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <SystemControls />
    </div>
  );
}

function SystemControls() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();

  const { data: isMaintenanceMode, isLoading } = useQuery({
    queryKey: ['admin', 'settings', 'maintenance_mode'],
    queryFn: async () => {
      const { data } = await api.get('/admin/settings/maintenance_mode');
      return data === 'true' || data === true;
    }
  });

  const mutation = useMutation({
    mutationFn: async (newValue: boolean) => {
      await api.put('/admin/settings/maintenance_mode', { value: newValue });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'maintenance_mode'] });
      if (variables) {
        toast.success(t('admin.settings.enableSuccess'));
      } else {
        toast.success(t('admin.settings.disableSuccess'));
      }
    },
    onError: () => {
      toast.error(t('errors.default'));
    }
  });

  const handleToggle = async (checked: boolean) => {
    if (checked) {
      const isConfirmed = await confirm(
        t('admin.settings.enableConfirmTitle'),
        t('admin.settings.enableConfirmText'),
        t('admin.settings.enable'),
        t('admin.settings.cancel')
      );
      if (isConfirmed) {
        mutation.mutate(true);
      }
    } else {
      mutation.mutate(false);
    }
  };

  return (
    <section>
      <h2 className="text-lg font-display font-bold text-theme-text mb-3 flex items-center gap-2">
        <Settings className="w-5 h-5 text-theme-muted" />
        {t('admin.settings.systemControls')}
      </h2>
      <div className="glass rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-theme-text">{t('admin.settings.maintenanceMode')}</h3>
            <p className="text-sm text-theme-muted mt-1 max-w-2xl">
              {t('admin.settings.maintenanceModeDesc')}
            </p>
            {!isLoading && (
              <div className="mt-3">
                {isMaintenanceMode ? (
                  <div className="flex items-center gap-2 text-warning-400 bg-warning-500/10 px-3 py-1.5 rounded w-fit text-sm font-semibold">
                    <ShieldAlert className="w-4 h-4" />
                    {t('admin.settings.maintenanceModeOnDesc')}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded w-fit text-sm font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    {t('admin.settings.maintenanceModeOffDesc')}
                  </div>
                )}
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-4">
            {isLoading || mutation.isPending ? (
              <Spinner />
            ) : (
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={isMaintenanceMode || false}
                  onChange={(e) => handleToggle(e.target.checked)}
                  disabled={mutation.isPending}
                />
                <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-warning-500"></div>
              </label>
            )}
          </div>
        </div>
      </div>
      <ConfirmDialog 
        open={confirmState.open} 
        title={confirmState.title} 
        message={confirmState.message} 
        confirmText={confirmState.confirmText} 
        cancelText={confirmState.cancelText} 
        onConfirm={handleConfirm} 
        onCancel={handleCancel}
      />
    </section>
  );
}


function AdminKpi({
  icon,
  label,
  value,
  color,
  bg,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  color: string;
  bg: string;
  loading?: boolean;
}) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className={`w-9 h-9 rounded-xl ${bg} flex items-center justify-center ${color}`}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-theme-text mt-2 leading-tight">
        {loading ? <Skeleton className="h-7 w-16" /> : typeof value === 'number' ? value.toLocaleString() : value}
      </p>
      <p className="text-xs text-theme-muted mt-0.5">{label}</p>
    </div>
  );
}


// --- Admin Users Page ---
export function AdminUsers() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [educationLevelFilter, setEducationLevelFilter] = useState('All');
  const [highSchoolSystemFilter, setHighSchoolSystemFilter] = useState('All');
  const [studyModeFilter, setStudyModeFilter] = useState('All');
  const [studyLanguageFilter, setStudyLanguageFilter] = useState('All');
  const [resetUser, setResetUser] = useState<any>(null);
  const [resetPasswordUser, setResetPasswordUser] = useState<any>(null);
  const [overrideUser, setOverrideUser] = useState<any>(null);
  const [grantAccessUser, setGrantAccessUser] = useState<any>(null);
  const [deleteUser, setDeleteUser] = useState<any>(null);

  const { data: users = [], isLoading: loading } = useQuery({
    queryKey: ['admin', 'users', search, roleFilter, statusFilter, educationLevelFilter, highSchoolSystemFilter, studyModeFilter, studyLanguageFilter],
    queryFn: async () => {
      let query = `/admin/users?`;
      if (search) query += `search=${encodeURIComponent(search)}&`;
      if (roleFilter !== 'All') query += `role=${roleFilter}&`;
      if (statusFilter !== 'All') query += `isActive=${statusFilter === 'Active' ? 'true' : 'false'}&`;
      if (educationLevelFilter !== 'All') query += `educationLevel=${educationLevelFilter}&`;
      if (highSchoolSystemFilter !== 'All') query += `highSchoolSystem=${highSchoolSystemFilter}&`;
      if (studyModeFilter !== 'All') query += `studyMode=${studyModeFilter}&`;
      if (studyLanguageFilter !== 'All') query += `studyLanguage=${studyLanguageFilter}&`;
      query += `take=1000`;
      const { data } = await api.get(query);
      const usersList = data?.items || data || [];
      return (Array.isArray(usersList) ? usersList : []).map((u: UserListItem) => ({
        ...u,
        full_name: u.fullName || 'Unknown',
        device_id: u.deviceId ?? null,
        is_active: u.isActive === undefined ? true : u.isActive,
        created_at: u.createdAt,
        profilePictureUrl: u.profilePictureUrl ?? null,
      } as UserListItem & { full_name: string; device_id: string | null; is_active: boolean; created_at: string; profilePictureUrl: string | null }));
    }
  });

  const { data: stats } = useQuery({
    queryKey: ['admin', 'users', 'stats'],
    queryFn: async () => {
      const { data } = await api.get('/admin/users/stats/overview');
      return data;
    }
  });

  const fetchExportData = async () => {
    let query = `/admin/users?`;
    if (search) query += `search=${encodeURIComponent(search)}&`;
    if (roleFilter !== 'All') query += `role=${roleFilter}&`;
    if (statusFilter !== 'All') query += `isActive=${statusFilter === 'Active' ? 'true' : 'false'}&`;
    if (educationLevelFilter !== 'All') query += `educationLevel=${educationLevelFilter}&`;
    if (highSchoolSystemFilter !== 'All') query += `highSchoolSystem=${highSchoolSystemFilter}&`;
    if (studyModeFilter !== 'All') query += `studyMode=${studyModeFilter}&`;
    if (studyLanguageFilter !== 'All') query += `studyLanguage=${studyLanguageFilter}&`;
    query += `take=1000000`;
    const { data } = await api.get(query);
    return data?.items || data || [];
  };

  const toggleSuspendMutation = useMutation({
    mutationFn: async (user: UserListItem & { full_name: string; is_active: boolean }) => {
      return api.put(`/admin/users/${user.id}`, { isActive: !user.is_active });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    }
  });

  const toggleInstructorMutation = useMutation({
    mutationFn: async (user: UserListItem & { full_name: string; role: string }) => {
      const newRole = user.role === 'INSTRUCTOR' ? 'STUDENT' : 'INSTRUCTOR';
      return api.put(`/admin/users/${user.id}`, { role: newRole });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/admin/users/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    }
  });

  async function handleToggleSuspend(user: UserListItem & { full_name: string; is_active: boolean }) {
    toggleSuspendMutation.mutate(user);
  }

  async function handleToggleInstructor(user: UserListItem & { full_name: string; role: string }) {
    toggleInstructorMutation.mutate(user);
  }

  type UserWithRemap = UserListItem & { 
    full_name: string; 
    device_id: string | null; 
    is_active: boolean; 
    created_at: string; 
    phoneNumber?: string | null; 
    parentPhoneNumber?: string | null; 
    highSchoolSystem?: string | null;
    studyMode?: string | null;
    studyLanguage?: string | null;
    highSchoolGrade?: string | null;
    traditionalBranch?: string | null;
    baccalaureatePath?: string | null;
    university?: string | null;
    faculty?: string | null;
    department?: string | null;
    academicYear?: string | null;
    otherUniversityName?: string | null;
    otherFacultyName?: string | null;
    otherDepartmentName?: string | null;
    otherProgramName?: string | null;
    academicUniversity?: { nameEn: string; nameAr: string; isOther: boolean } | null;
    academicFaculty?: { nameEn: string; nameAr: string; isOther: boolean } | null;
    academicDepartment?: { nameEn: string; nameAr: string; isOther: boolean } | null;
    academicProgram?: { nameEn: string; nameAr: string; isOther: boolean } | null;
  };
  const filtered = users; // Filtering is now handled securely by the backend

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-theme-text">{t('admin.users.title')}</h1>
          <p className="text-sm text-theme-muted mt-1">{t('admin.users.subtitle')}</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full">
          <select 
            className="input w-full sm:w-auto"
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
          >
            <option value="All">All Roles</option>
            <option value="STUDENT">Student</option>
            <option value="INSTRUCTOR">Instructor</option>
            <option value="ADMIN">Admin</option>
          </select>
          <select 
            className="input w-full sm:w-auto"
            value={educationLevelFilter}
            onChange={e => setEducationLevelFilter(e.target.value)}
          >
            <option value="All">All Levels</option>
            <option value="HIGH_SCHOOL">High School</option>
            <option value="UNIVERSITY">University</option>
          </select>
          {educationLevelFilter === 'HIGH_SCHOOL' && (
            <>
              <select 
                className="input w-full sm:w-auto"
                value={highSchoolSystemFilter}
                onChange={e => setHighSchoolSystemFilter(e.target.value)}
              >
                <option value="All">All Systems</option>
                <option value="TRADITIONAL">Traditional</option>
                <option value="BACCALAUREATE">Baccalaureate</option>
              </select>
              <select 
                className="input w-full sm:w-auto"
                value={studyModeFilter}
                onChange={e => setStudyModeFilter(e.target.value)}
              >
                <option value="All">All Modes</option>
                <option value="ONLINE">Online</option>
                <option value="CENTER">Center</option>
              </select>
              <select 
                className="input w-full sm:w-auto"
                value={studyLanguageFilter}
                onChange={e => setStudyLanguageFilter(e.target.value)}
              >
                <option value="All">All Languages</option>
                <option value="ARABIC">Arabic</option>
                <option value="ENGLISH">English</option>
              </select>
            </>
          )}
          <select 
            className="input w-full sm:w-auto"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
          </select>
          <div className="w-full sm:w-64">
            <SearchBox value={search} onChange={setSearch} placeholder="Search by name, email or phone..." />
          </div>
          <div className="flex gap-2">
            <button 
              onClick={async () => {
                const toastId = toast.loading('Fetching data for export...');
                try {
                  const exportData = await fetchExportData();
                  const headers = ['معرف المستخدم', 'الاسم بالكامل', 'البريد الإلكتروني', 'رقم الهاتف', 'رقم هاتف ولي الأمر', 'الدور', 'المرحلة الدراسية', 'النظام', 'نظام الدراسة', 'لغة الدراسة', 'الصف', 'الشعبة', 'المسار', 'الجامعة', 'الكلية', 'القسم', 'البرنامج', 'نشط', 'الجهاز مرتبط', 'نقاط الخبرة', 'تاريخ الانضمام'];
                  const rows = exportData.map((u: any) => [
                    u.id || '',
                    u.full_name || u.fullName || '',
                    u.email || '',
                    u.phoneNumber || '',
                    u.parentPhoneNumber || '',
                    getArabicLabel(u.role),
                    getArabicLabel(u.educationLevel),
                    getArabicLabel(u.highSchoolSystem),
                    getArabicLabel(u.studyMode),
                    getArabicLabel(u.studyLanguage),
                    getArabicLabel(u.highSchoolGrade),
                    getArabicLabel(u.traditionalBranch),
                    getArabicLabel(u.baccalaureatePath),
                    u.academicUniversity?.nameAr || u.academicUniversity?.nameEn || u.otherUniversityName || u.university || '',
                    u.academicFaculty?.nameAr || u.academicFaculty?.nameEn || u.otherFacultyName || u.faculty || '',
                    u.academicDepartment?.nameAr || u.academicDepartment?.nameEn || u.otherDepartmentName || u.department || '',
                    u.academicProgram?.nameAr || u.academicProgram?.nameEn || u.otherProgramName || u.program || '',
                    (u.is_active !== undefined ? u.is_active : u.isActive) ? 'نعم' : 'لا',
                    (u.device_id || u.deviceId) ? 'نعم' : 'لا',
                    u.xp || 0,
                    new Date(u.created_at || u.createdAt).toLocaleDateString('ar-EG')
                  ]);
                  downloadCsv(headers, rows, 'platform_users.csv');
                  toast.success('Export downloaded!', { id: toastId });
                } catch (e) {
                  console.error(e);
                  toast.error('Export failed', { id: toastId });
                }
              }} 
              className="btn-secondary whitespace-nowrap"
            >
              Export CSV
            </button>
            <button 
              onClick={async () => {
                const toastId = toast.loading('Fetching data for print...');
                try {
                  const exportData = await fetchExportData();
                  const headers = ['معرف المستخدم', 'الاسم بالكامل', 'البريد الإلكتروني', 'رقم الهاتف', 'رقم هاتف ولي الأمر', 'الدور', 'المرحلة الدراسية', 'النظام', 'نظام الدراسة', 'لغة الدراسة', 'الصف', 'الشعبة', 'المسار', 'الجامعة', 'الكلية', 'القسم', 'البرنامج', 'نشط', 'الجهاز مرتبط', 'نقاط الخبرة', 'تاريخ الانضمام'];
                  const rows = exportData.map((u: any) => [
                    u.id || '',
                    u.full_name || u.fullName || '',
                    u.email || '',
                    u.phoneNumber || '',
                    u.parentPhoneNumber || '',
                    getArabicLabel(u.role),
                    getArabicLabel(u.educationLevel),
                    getArabicLabel(u.highSchoolSystem),
                    getArabicLabel(u.studyMode),
                    getArabicLabel(u.studyLanguage),
                    getArabicLabel(u.highSchoolGrade),
                    getArabicLabel(u.traditionalBranch),
                    getArabicLabel(u.baccalaureatePath),
                    u.academicUniversity?.nameAr || u.academicUniversity?.nameEn || u.otherUniversityName || u.university || '',
                    u.academicFaculty?.nameAr || u.academicFaculty?.nameEn || u.otherFacultyName || u.faculty || '',
                    u.academicDepartment?.nameAr || u.academicDepartment?.nameEn || u.otherDepartmentName || u.department || '',
                    u.academicProgram?.nameAr || u.academicProgram?.nameEn || u.otherProgramName || u.program || '',
                    (u.is_active !== undefined ? u.is_active : u.isActive) ? 'نعم' : 'لا',
                    (u.device_id || u.deviceId) ? 'نعم' : 'لا',
                    u.xp || 0,
                    new Date(u.created_at || u.createdAt).toLocaleDateString('ar-EG')
                  ]);
                  toast.dismiss(toastId);
                  printTable(headers, rows, 'تقرير إدارة المستخدمين');
                } catch (e) {
                  console.error(e);
                  toast.error('Print failed', { id: toastId });
                }
              }} 
              className="btn-secondary whitespace-nowrap"
            >
              <Printer className="w-4 h-4 mr-2" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass p-4 rounded-xl flex flex-col items-center justify-center text-center">
            <h3 className="text-sm font-semibold text-theme-muted uppercase tracking-wider mb-1">Total Students</h3>
            <p className="text-4xl font-display font-bold text-accent-400">{stats.totalStudents}</p>
          </div>
          <div className="glass p-4 rounded-xl flex flex-col">
            <h3 className="text-sm font-semibold text-theme-muted uppercase tracking-wider mb-2">High School ({stats.highSchoolTotal})</h3>
            <div className="flex-1 overflow-y-auto pr-2" style={{ maxHeight: '120px' }}>
              {stats.highSchoolBreakdown?.grade && Object.entries(stats.highSchoolBreakdown.grade).map(([sys, count]) => (
                <div key={sys} className="flex justify-between text-xs text-theme-muted mt-1.5 border-b border-white/[0.05] pb-1">
                  <span>{getArabicLabel(sys)}</span>
                  <span className="font-bold text-theme-text">{count as number}</span>
                </div>
              ))}
              {stats.highSchoolBreakdown?.branch && Object.entries(stats.highSchoolBreakdown.branch).map(([sys, count]) => (
                <div key={sys} className="flex justify-between text-xs text-theme-muted mt-1.5 border-b border-white/[0.05] pb-1">
                  <span>{getArabicLabel(sys)}</span>
                  <span className="font-bold text-theme-text">{count as number}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="glass p-4 rounded-xl flex flex-col">
            <h3 className="text-sm font-semibold text-theme-muted uppercase tracking-wider mb-2">University ({stats.universityTotal})</h3>
            <div className="flex-1 overflow-y-auto pr-2" style={{ maxHeight: '120px' }}>
              {stats.universityBreakdown?.university && Object.entries(stats.universityBreakdown.university).map(([uni, count]) => (
                <div key={uni} className="flex justify-between text-xs text-theme-muted mt-1.5 border-b border-white/[0.05] pb-1">
                  <span className="truncate mr-2" title={uni}>{uni}</span>
                  <span className="font-bold text-theme-text">{count as number}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="glass p-4 rounded-xl flex flex-col">
            <h3 className="text-sm font-semibold text-theme-muted uppercase tracking-wider mb-2">University Details</h3>
            <div className="flex-1 overflow-y-auto pr-2" style={{ maxHeight: '120px' }}>
              {stats.universityBreakdown?.faculty && Object.entries(stats.universityBreakdown.faculty).map(([f, c]) => (
                <div key={f} className="flex justify-between text-xs text-theme-muted mt-1.5 border-b border-white/[0.05] pb-1">
                  <span className="truncate mr-2" title={f}>{f}</span>
                  <span className="font-bold text-theme-text">{c as number}</span>
                </div>
              ))}
              {stats.universityBreakdown?.department && Object.entries(stats.universityBreakdown.department).map(([d, c]) => (
                <div key={d} className="flex justify-between text-xs text-theme-muted mt-1.5 border-b border-white/[0.05] pb-1">
                  <span className="truncate mr-2 text-warning-300" title={d}>{d}</span>
                  <span className="font-bold text-theme-text">{c as number}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <Skeleton className="h-96" />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Users className="w-8 h-8" />} title="No users found" />
      ) : (
        <div className="glass rounded-2xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-theme-muted border-b border-theme-border">
                <th className="p-4 text-start">Name</th>
                <th className="p-4 text-start">Role</th>
                <th className="p-4 text-start">Device</th>
                <th className="p-4 text-start">XP</th>
                <th className="p-4 text-start">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filtered.map((u: UserWithRemap) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      {u.profilePictureUrl ? (
                        <img 
                          src={u.profilePictureUrl} 
                          alt={u.full_name} 
                          loading="lazy"
                          className="w-9 h-9 rounded-full object-cover border border-white/[0.1]" 
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-accent-500 to-secondary-500 flex items-center justify-center text-white font-bold text-sm">
                          {u.full_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        {u.role === 'STUDENT' ? (
                          <Link to={`/admin/student-360/${u.id}`} className="font-semibold text-theme-text hover:text-accent-600 dark:hover:text-accent-300 hover:underline">
                            {u.full_name}
                          </Link>
                        ) : (
                          <p className="font-semibold text-theme-text">{u.full_name}</p>
                        )}
                        <p className="text-xs text-theme-muted mb-0.5">{u.email}</p>
                        {(u.phoneNumber || u.parentPhoneNumber) && (
                          <div className="flex flex-col gap-0.5 mt-1">
                            {u.phoneNumber && <span className="text-[11px] text-theme-text/60 font-mono">📞 {u.phoneNumber}</span>}
                            {u.parentPhoneNumber && <span className="text-[11px] text-theme-text/60 font-mono">👨‍👩‍👧 {u.parentPhoneNumber} (Parent)</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge variant={u.role === 'ADMIN' ? 'gold' : u.role === 'INSTRUCTOR' ? 'accent' : 'success'}>
                        {u.role}
                      </Badge>
                      {u.role === 'STUDENT' && u.educationLevel && (
                        <>
                          <Badge variant="default">
                            {u.educationLevel === 'HIGH_SCHOOL' ? 'High School' : 'University'}
                          </Badge>
                          {u.educationLevel === 'HIGH_SCHOOL' && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {u.highSchoolSystem === 'TRADITIONAL' && <Badge variant="accent">Trad</Badge>}
                              {u.highSchoolSystem === 'BACCALAUREATE' && <Badge variant="accent">Bacc</Badge>}
                              {u.studyMode === 'ONLINE' && <Badge variant="default">Online</Badge>}
                              {u.studyMode === 'CENTER' && <Badge variant="default">Center</Badge>}
                              {u.studyLanguage === 'ARABIC' && <Badge variant="default">AR</Badge>}
                              {u.studyLanguage === 'ENGLISH' && <Badge variant="default">EN</Badge>}
                              {u.highSchoolGrade === 'GRADE_1' && <Badge variant="warning">G1</Badge>}
                              {u.highSchoolGrade === 'GRADE_2' && <Badge variant="warning">G2</Badge>}
                              {u.highSchoolGrade === 'GRADE_3' && <Badge variant="warning">G3</Badge>}
                              {u.traditionalBranch === 'SCIENCE' && <Badge variant="info">Sci</Badge>}
                              {u.traditionalBranch === 'SCIENCE_BIOLOGY' && <Badge variant="info">SciBio</Badge>}
                              {u.traditionalBranch === 'SCIENCE_MATH' && <Badge variant="info">SciMath</Badge>}
                              {u.traditionalBranch === 'LITERARY' && <Badge variant="info">Lit</Badge>}
                              {u.baccalaureatePath === 'MEDICINE_AND_LIFE_SCIENCES' && <Badge variant="info">Med</Badge>}
                              {u.baccalaureatePath === 'ENGINEERING_AND_COMPUTER_SCIENCE' && <Badge variant="info">Eng</Badge>}
                              {u.baccalaureatePath === 'BUSINESS' && <Badge variant="info">Bus</Badge>}
                              {u.baccalaureatePath === 'ARTS_AND_HUMANITIES' && <Badge variant="info">Arts</Badge>}
                            </div>
                          )}
                          {u.educationLevel === 'UNIVERSITY' && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {(u.academicUniversity?.nameEn || u.academicUniversity?.nameAr || u.otherUniversityName) && (
                                <span title={(u.academicUniversity?.nameEn || u.academicUniversity?.nameAr || u.otherUniversityName) || undefined}>
                                  <Badge variant="accent">
                                    {getAbbreviation(u.academicUniversity?.nameEn || u.academicUniversity?.nameAr || u.otherUniversityName)}
                                  </Badge>
                                </span>
                              )}
                              {(u.academicFaculty?.nameEn || u.academicFaculty?.nameAr || u.otherFacultyName) && (
                                <span title={(u.academicFaculty?.nameEn || u.academicFaculty?.nameAr || u.otherFacultyName) || undefined}>
                                  <Badge variant="default">
                                    {getAbbreviation(u.academicFaculty?.nameEn || u.academicFaculty?.nameAr || u.otherFacultyName)}
                                  </Badge>
                                </span>
                              )}
                              {(u.academicDepartment?.nameEn || u.academicDepartment?.nameAr || u.otherDepartmentName) && (
                                <span title={(u.academicDepartment?.nameEn || u.academicDepartment?.nameAr || u.otherDepartmentName) || undefined}>
                                  <Badge variant="info">
                                    {getAbbreviation(u.academicDepartment?.nameEn || u.academicDepartment?.nameAr || u.otherDepartmentName)}
                                  </Badge>
                                </span>
                              )}
                              {(u.academicProgram?.nameEn || u.academicProgram?.nameAr || u.otherProgramName) && (
                                <span title={(u.academicProgram?.nameEn || u.academicProgram?.nameAr || u.otherProgramName) || undefined}>
                                  <Badge variant="warning">
                                    {getAbbreviation(u.academicProgram?.nameEn || u.academicProgram?.nameAr || u.otherProgramName)}
                                  </Badge>
                                </span>
                              )}
                            </div>
                          )}
                        </>
                      )}
                      {!u.is_active && <Badge variant="error">Suspended</Badge>}
                    </div>
                  </td>
                  <td className="p-4">
                    {u.deviceId ? (
                      <span className="text-xs text-theme-muted flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-secondary-400" />
                        Bound
                      </span>
                    ) : (
                      <span className="text-xs text-theme-muted">Not bound</span>
                    )}
                  </td>
                  <td className="p-4 font-semibold text-gold-700 dark:text-gold-300">{(u.xp || 0).toLocaleString()}</td>
                  <td className="p-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {u.role === 'STUDENT' && (
                        <Link to={`/admin/student-360/${u.id}`} className="btn-secondary !px-3 !py-1.5 text-xs">
                          <User className="w-3.5 h-3.5" />
                          {t('admin.users.profile')}
                        </Link>
                      )}
                      <ActionsMenu
                        label={t('admin.users.actions')}
                        items={[
                          ...(u.role === 'STUDENT'
                            ? [
                                { label: t('admin.users.grantAccess'), icon: <Key className="w-4 h-4" />, onClick: () => setGrantAccessUser(u) },
                                { label: t('admin.users.unlockProgress'), icon: <TrendingUp className="w-4 h-4" />, onClick: () => setOverrideUser(u) },
                                {
                                  label: t('admin.users.resetDevice'),
                                  icon: <RotateCcw className="w-4 h-4" />,
                                  onClick: () => setResetUser(u),
                                  disabled: !u.deviceId,
                                  hint: t('admin.users.noDevice'),
                                },
                                { label: t('admin.users.resetPassword'), icon: <KeyRound className="w-4 h-4" />, onClick: () => setResetPasswordUser(u) },
                              ]
                            : []),
                          ...(u.id !== profile?.id
                            ? [
                                {
                                  label: u.role === 'INSTRUCTOR' ? t('admin.users.demote') : t('admin.users.makeInstructor'),
                                  icon: <Shield className="w-4 h-4" />,
                                  onClick: () => handleToggleInstructor(u),
                                  separated: u.role === 'STUDENT',
                                },
                                {
                                  label: u.is_active ? t('admin.users.suspend') : t('admin.users.activate'),
                                  icon: <AlertCircle className="w-4 h-4" />,
                                  onClick: () => handleToggleSuspend(u),
                                },
                                { label: t('admin.users.delete'), icon: <Trash2 className="w-4 h-4" />, onClick: () => setDeleteUser(u), danger: true, separated: true },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ResetDeviceModal
        user={resetUser}
        onClose={() => setResetUser(null)}
        onReset={async () => {
          if (!resetUser) return;
          try {
            await api.post(`/admin/users/${resetUser.id}/reset-device`);
            setResetUser(null);
            queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
          } catch(e) { console.error(e); }
        }}
      />

      <ResetPasswordModal
        user={resetPasswordUser}
        onClose={() => setResetPasswordUser(null)}
        onReset={async (newPassword) => {
          if (!resetPasswordUser) return;
          try {
            await api.post(`/admin/users/${resetPasswordUser.id}/reset-password`, { newPassword });
            setResetPasswordUser(null);
            toast.success('Password reset successfully.');
          } catch(e) {
            console.error(e);
            toast.error('Failed to reset password.');
          }
        }}
      />

      <OverrideModal
        user={overrideUser}
        onClose={() => setOverrideUser(null)}
      />

      <GrantAccessModal
        user={grantAccessUser}
        onClose={() => setGrantAccessUser(null)}
      />

      <DeleteUserModal
        user={deleteUser}
        onClose={() => setDeleteUser(null)}
        onDelete={async () => {
          if (!deleteUser) return;
          deleteMutation.mutate(deleteUser.id);
          setDeleteUser(null);
        }}
      />
    </div>
  );
}

function ResetDeviceModal({
  user,
  onClose,
  onReset,
}: {
  user: Profile | null;
  onClose: () => void;
  onReset: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={!!user} onClose={onClose} title="Reset Device Binding" description={user ? `${user.full_name} will be able to log in from a new device.` : ''}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-warning-500/10 border border-warning-500/20 p-3">
          <AlertCircle className="w-4 h-4 text-warning-700 dark:text-warning-300 mt-0.5 shrink-0" />
          <p className="text-sm text-warning-200">
            This will clear the device fingerprint bound to this account. The student will be prompted
            to bind a new device on their next login.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">Cancel</button>
          <button
            onClick={async () => { setBusy(true); await onReset(); setBusy(false); }}
            disabled={busy}
            className="btn-danger"
          >
            <RotateCcw className="w-4 h-4" />
            {busy ? 'Resetting…' : 'Reset Device'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({
  user,
  onClose,
  onReset,
}: {
  user: Profile | null;
  onClose: () => void;
  onReset: (newPassword: string) => Promise<void>;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) {
      setNewPassword('');
      setConfirmPassword('');
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setBusy(true);
    await onReset(newPassword);
    setBusy(false);
  };

  return (
    <Modal open={!!user} onClose={onClose} title="Reset Password" description={user ? `Set a new temporary password for ${user.full_name} (${user.email}).` : ''}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-warning-500/10 border border-warning-500/20 p-3 mb-4">
          <AlertCircle className="w-4 h-4 text-warning-700 dark:text-warning-300 mt-0.5 shrink-0" />
          <p className="text-sm text-warning-200">
            This will immediately overwrite the student's password and log them out of all active sessions.
          </p>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-theme-text mb-1">New Password</label>
          <input dir="auto"
            type="password"
            className="input w-full"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={6}
            required
            autoComplete="new-password"
            placeholder="At least 6 characters"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-theme-text mb-1">Confirm Password</label>
          <input dir="auto"
            type="password"
            className="input w-full"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={6}
            required
            autoComplete="new-password"
            placeholder="Re-type new password"
          />
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button
            type="submit"
            disabled={busy || !newPassword || !confirmPassword}
            className="btn-danger"
          >
            <KeyRound className="w-4 h-4" />
            {busy ? 'Resetting…' : 'Reset Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function OverrideModal({
  user,
  onClose,
}: {
  user: Profile | null;
  onClose: () => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const fetchItems = useCallback(() => {
    if (!user) return;
    setLoading(true);
    api.get(`/admin/users/${user.id}/unlockable-items`)
       .then(res => setItems(res.data))
       .catch(console.error)
       .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const handleOverride = async (itemType: string, itemId: string) => {
    if (!user) return;
    setBusy(true);
    try {
      await api.post('/admin/progress/override', {
        studentId: user.id,
        itemType,
        itemId
      });
      fetchItems(); // Refresh the list without closing
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  const grouped = items.reduce((acc, item) => {
    if (!acc[item.parentCourseTitle]) acc[item.parentCourseTitle] = { courseId: item.parentCourseId, items: [] };
    acc[item.parentCourseTitle].items.push(item);
    return acc;
  }, {} as Record<string, { courseId: string, items: any[] }>);

  return (
    <Modal open={!!user} onClose={onClose} title="Force-Unlock Progress" description={user ? `Bypass drip progression for ${user.full_name}.` : ''} size="lg">
      <div className="space-y-6">
        {loading ? (
          <Skeleton className="h-40" />
        ) : items.length === 0 ? (
          <p className="text-sm text-theme-muted text-center py-6">No lockable items found.</p>
        ) : (
          <div className="max-h-[32rem] overflow-y-auto scrollbar-thin space-y-6 pr-2">
            {Object.entries(grouped).map(([courseTitle, group]: [string, any]) => (
              <div key={courseTitle} className="glass rounded-xl overflow-hidden border border-white/[0.05]">
                <div className="bg-white/[0.02] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.05]">
                  <h3 className="font-semibold text-theme-text text-lg">{courseTitle}</h3>
                  <button 
                    onClick={() => handleOverride('COURSE', group.courseId)}
                    disabled={busy}
                    className="btn-primary text-xs py-1.5 px-3 whitespace-nowrap"
                  >
                    Mark Entire Course Completed
                  </button>
                </div>
                <div className="divide-y divide-white/[0.02]">
                  {group.items.map((item: any) => (
                    <div key={item.id} className="p-3 sm:px-4 flex items-center justify-between hover:bg-white/[0.01]">
                      <div className="flex items-center gap-3 min-w-0 pr-4">
                        <span className={`text-[10px] font-bold tracking-wider px-2 py-1 rounded uppercase shrink-0 ${
                          item.type === 'EXAM' ? 'text-error-400 bg-error-500/10' :
                          item.type === 'QUIZ' ? 'text-primary-400 bg-primary-500/10' :
                          'text-accent-400 bg-accent-500/10'
                        }`}>
                          {item.type}
                        </span>
                        <p className="text-sm text-theme-text truncate" title={item.title}>{item.title}</p>
                      </div>
                      <div className="shrink-0">
                        {item.isCompleted ? (
                          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-success-500/10 text-success-400 text-xs font-medium border border-success-500/20">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Passed
                          </div>
                        ) : (
                          <button
                            onClick={() => handleOverride(item.type, item.id)}
                            disabled={busy}
                            className="btn-ghost text-xs py-1 px-3 text-theme-muted hover:text-theme-text"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function GrantAccessModal({
  user,
  onClose,
}: {
  user: Profile | null;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<{ courses: any[], lectures: any[] }>({ courses: [], lectures: [] });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [validityDays, setValidityDays] = useState<string>('');

  useEffect(() => {
    if (!search || search.length < 2) {
      setResults({ courses: [], lectures: [] });
      return;
    }
    setLoading(true);
    const t = setTimeout(() => {
      api.get(`/admin/catalog/search?q=${search}`)
         .then(res => setResults(res.data))
         .finally(() => setLoading(false));
    }, 500);
    return () => clearTimeout(t);
  }, [search]);

  const handleGrant = async (type: string, id: string) => {
    if (!user) return;
    setBusy(true);
    try {
      const days = validityDays ? parseInt(validityDays, 10) : undefined;
      if (type === 'COURSE') {
        await api.post(`/admin/users/${user.id}/grant-course`, { courseId: id, validityDays: days });
      } else {
        await api.post(`/admin/users/${user.id}/grant-lecture`, { lectureId: id, validityDays: days });
      }
      onClose();
    } catch(e) { console.error(e); } finally { setBusy(false); }
  };

  // Handouts only: the course files, as if the student redeemed a course-files code (no expiry).
  const handleHandouts = async (id: string, remove: boolean) => {
    if (!user) return;
    if (remove && !confirm('Remove handouts access for this course?')) return;
    setBusy(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/${remove ? 'remove-course-files' : 'grant-course-files'}`, { courseId: id });
      toast.success(res.data?.message || (remove ? 'Handouts access removed' : 'Handouts unlocked'));
      onClose();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Action failed');
    } finally { setBusy(false); }
  };

  const handleRevoke = async (type: string, id: string) => {
    if (!user) return;
    if (!confirm('Are you sure you want to revoke access?')) return;
    setBusy(true);
    try {
      if (type === 'COURSE') {
        await api.post(`/admin/users/${user.id}/remove-course`, { courseId: id });
      } else {
        await api.post(`/admin/users/${user.id}/remove-lecture`, { lectureId: id });
      }
      onClose();
    } catch(e) { console.error(e); } finally { setBusy(false); }
  };

  return (
    <Modal open={!!user} onClose={onClose} title="Direct Grant Access" description={user ? `Grant a course, only its handouts, or a lecture to ${user.full_name}.` : ''} size="lg">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full">
            <SearchBox value={search} onChange={setSearch} placeholder="Search courses and lectures..." />
          </div>
          <div className="w-full sm:w-40 shrink-0">
            <input dir="auto" type="number" placeholder="Days (Opt)" value={validityDays} onChange={e => setValidityDays(e.target.value)} className="w-full bg-transparent border border-white/[0.08] text-theme-text rounded-lg px-4 py-2.5 focus:outline-none focus:border-accent-500" title="Leave blank for lifetime access" />
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-40" />
        ) : (results.courses.length === 0 && results.lectures.length === 0) ? (
          <p className="text-sm text-theme-muted text-center py-6">No results found.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto scrollbar-thin divide-y divide-white/[0.04] glass rounded-xl border border-white/[0.05]">
            {results.courses.map((c) => (
              <div key={c.id} className="p-3 sm:px-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors">
                <div className="flex items-center gap-3 min-w-0 pr-4">
                   <span className="shrink-0 text-[10px] font-bold text-primary-400 bg-primary-500/10 px-2 py-1 rounded">COURSE</span>
                   <p className="text-sm text-theme-text truncate">{c.title}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleGrant('COURSE', c.id)} disabled={busy} className="shrink-0 btn-secondary text-xs px-3">Grant Access</button>
                  <button onClick={() => handleHandouts(c.id, false)} disabled={busy} className="shrink-0 btn-secondary text-xs px-3" title="Only the course files, as if the student bought a course-files code">Handouts Only</button>
                  <button onClick={() => handleRevoke('COURSE', c.id)} disabled={busy} className="shrink-0 btn-danger text-xs px-3">Revoke Access</button>
                  <button onClick={() => handleHandouts(c.id, true)} disabled={busy} className="shrink-0 btn-danger text-xs px-3">Revoke Handouts</button>
                </div>
              </div>
            ))}
            {results.lectures.map((l) => (
              <div key={l.id} className="p-3 sm:px-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors">
                <div className="flex flex-col gap-1 min-w-0 pr-4">
                   <div className="flex items-center gap-3">
                     <span className="shrink-0 text-[10px] font-bold text-accent-400 bg-accent-500/10 px-2 py-1 rounded">LECTURE</span>
                     <p className="text-sm text-theme-text truncate" title={l.title}>{l.title}</p>
                   </div>
                   <p className="text-xs text-theme-muted sm:pl-[4.5rem] truncate" title={l.courseTitle}>in {l.courseTitle}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleGrant('LECTURE', l.id)} disabled={busy} className="shrink-0 btn-secondary text-xs px-3">Grant Access</button>
                  <button onClick={() => handleRevoke('LECTURE', l.id)} disabled={busy} className="shrink-0 btn-danger text-xs px-3">Revoke Access</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function DeleteUserModal({
  user,
  onClose,
  onDelete,
}: {
  user: Profile | null;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={!!user} onClose={onClose} title="Delete User" description={user ? `Are you sure you want to permanently delete ${user.full_name}?` : ''}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-error-500/10 border border-error-500/20 p-3">
          <AlertCircle className="w-4 h-4 text-error-300 mt-0.5 shrink-0" />
          <p className="text-sm text-error-200">
            This action cannot be undone. All of this user's progress, records, and history will be permanently erased from the platform.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">Cancel</button>
          <button
            onClick={async () => { setBusy(true); await onDelete(); setBusy(false); }}
            disabled={busy}
            className="btn-danger"
          >
            <Trash2 className="w-4 h-4" />
            {busy ? 'Deleting…' : 'Delete Account'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// --- Admin Codes Page ---
export function AdminCodes() {
  const [codes, setCodes] = useState<ActivationCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [audienceFilter, setAudienceFilter] = useState('All');

  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();

  const loadCodes = useCallback(async () => {
    try {
      let query = `/activation-codes?`;
      if (search) query += `search=${encodeURIComponent(search)}&`;
      if (statusFilter !== 'All') query += `status=${statusFilter}&`;
      if (typeFilter !== 'All') query += `targetType=${typeFilter}&`;
      if (audienceFilter !== 'All') query += `educationLevel=${audienceFilter}&`;

      const { data } = await api.get(query);
      setCodes(data.items || data);
    } catch(e) {
      console.error(e);
    }
    setLoading(false);
  }, [search, statusFilter, typeFilter, audienceFilter]);

  const fetchExportData = async () => {
    let query = `/activation-codes?`;
    if (search) query += `search=${encodeURIComponent(search)}&`;
    if (statusFilter !== 'All') query += `status=${statusFilter}&`;
    if (typeFilter !== 'All') query += `targetType=${typeFilter}&`;
    if (audienceFilter !== 'All') query += `educationLevel=${audienceFilter}&`;
    query += `take=1000000`;

    const { data } = await api.get(query);
    return data?.items || data || [];
  };

  useEffect(() => {
    loadCodes();
  }, [loadCodes]);

  const handleDeactivate = async (id: string) => {
    const ok = await confirm('Deactivate Code', 'Are you sure you want to instantly deactivate this code?');
    if (!ok) return;
    try {
      await api.post(`/activation-codes/${id}/deactivate`);
      toast.success('Code deactivated successfully.');
      loadCodes();
    } catch (e) {
      console.error(e);
      toast.error('Failed to deactivate code.');
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm('Delete Code', 'Are you sure you want to permanently delete this code? This action cannot be undone.');
    if (!ok) return;
    try {
      await api.delete(`/activation-codes/${id}`);
      toast.success('Code deleted successfully.');
      loadCodes();
    } catch (e) {
      console.error(e);
      toast.error('Failed to delete code.');
    }
  };

  const handleClearAll = async () => {
    const ok = await confirm('Clear All Codes', 'Are you absolutely sure you want to delete ALL activation codes in the platform? This is irreversible!');
    if (!ok) return;
    try {
      await api.delete(`/activation-codes/all`);
      toast.success('All codes cleared successfully.');
      loadCodes();
    } catch (e) {
      console.error(e);
      toast.error('Failed to clear codes.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-theme-text">All Activation Codes</h1>
          <p className="text-sm text-theme-muted mt-1">Platform-wide code generation and redemption tracking.</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full flex-wrap">
          <select 
            className="input w-full sm:w-auto text-sm"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="REDEEMED">Redeemed</option>
          </select>
          <select 
            className="input w-full sm:w-auto text-sm"
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
          >
            <option value="All">All Types</option>
            <option value="LECTURE">Lecture</option>
            <option value="COURSE">Full Course</option>
            <option value="FILE">File Attachment</option>
            <option value="COURSE_FILES">Course Files</option>
          </select>
          <select 
            className="input w-full sm:w-auto text-sm"
            value={audienceFilter}
            onChange={e => setAudienceFilter(e.target.value)}
          >
            <option value="All">All Audiences</option>
            <option value="HIGH_SCHOOL">High School</option>
            <option value="UNIVERSITY">University</option>
          </select>
          <div className="flex-1 w-full sm:w-auto min-w-[200px] relative">
            <input dir="auto"
              type="text"
              className="input w-full pl-10"
              placeholder="Search code..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <Search className="w-4 h-4 text-theme-muted absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
          <button 
            onClick={async () => {
              const toastId = toast.loading('Fetching data for export...');
              try {
                const exportData = await fetchExportData();
                const headers = ['Code', 'Type', 'Education Level', 'Status', 'Redeemed Course', 'Redeemed Lecture', 'Redeemed File', 'Redeemed By', 'Created At'];
                const rows = exportData.map((c: any) => [
                  c.code || '',
                  c.targetType || '',
                  formatEducationLevel(c.educationLevel),
                  formatCodeStatus(c.status),
                  c.courseTitle || '',
                  c.lectureTitle || '',
                  c.attachmentTitle || '',
                  c.redeemerName || '',
                  new Date(c.createdAt).toLocaleDateString()
                ]);
                downloadCsv(headers, rows, 'activation_codes.csv');
                toast.success('Export downloaded!', { id: toastId });
              } catch (e) {
                console.error(e);
                toast.error('Export failed', { id: toastId });
              }
            }} 
            className="btn-secondary whitespace-nowrap"
          >
            Export CSV
          </button>
          <button 
            onClick={async () => {
              const toastId = toast.loading('Fetching data for print...');
              try {
                const exportData = await fetchExportData();
                const headers = ['Code', 'Type', 'Education Level', 'Status', 'Redeemed Course', 'Redeemed Lecture', 'Redeemed File', 'Redeemed By', 'Created At'];
                const rows = exportData.map((c: any) => [
                  c.code || '',
                  c.targetType || '',
                  formatEducationLevel(c.educationLevel),
                  formatCodeStatus(c.status),
                  c.courseTitle || '',
                  c.lectureTitle || '',
                  c.attachmentTitle || '',
                  c.redeemerName || '',
                  new Date(c.createdAt).toLocaleDateString()
                ]);
                toast.dismiss(toastId);
                printTable(headers, rows, 'تقرير أكواد التفعيل');
              } catch (e) {
                console.error(e);
                toast.error('Print failed', { id: toastId });
              }
            }} 
            className="btn-secondary whitespace-nowrap"
          >
            <Printer className="w-4 h-4 mr-2" />
            Print / PDF
          </button>
          <button onClick={handleClearAll} className="btn-secondary text-error-400 hover:text-error-300 border-error-500/20 hover:bg-error-500/10">
            <Trash2 className="w-4 h-4 mr-2" /> Clear All
          </button>
          <button onClick={() => setGenModalOpen(true)} className="btn-primary">
            <KeyRound className="w-4 h-4 mr-2" /> Generate Codes
          </button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-96" />
      ) : codes.length === 0 ? (
        <EmptyState icon={<KeyRound className="w-8 h-8" />} title="No codes yet" description="Generate codes here to distribute to your students." />
      ) : (
        <div className="glass rounded-2xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-theme-muted border-b border-theme-border">
                <th className="p-4 text-start">Code</th>
                <th className="p-4 text-start">Type</th>
                <th className="p-4 text-start">Audience</th>
                <th className="p-4 text-start">Status</th>
                <th className="p-4 text-start">Redeemed For</th>
                <th className="p-4 text-start">Redeemed File</th>
                <th className="p-4 text-start">Redeemed By</th>
                <th className="p-4 text-start">Created</th>
                <th className="p-4 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {codes.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <code className={`font-mono font-bold tracking-wider ${c.isCopied ? 'text-theme-muted opacity-50' : 'text-accent-200'}`}>
                        {c.code}
                      </code>
                      <CopyButton 
                        text={c.code} 
                        onCopy={() => {
                          api.post(`/activation-codes/${c.id}/mark-copied`).then(() => {
                            setCodes(prev => prev.map(p => p.id === c.id ? { ...p, isCopied: true } : p));
                          }).catch(console.error);
                        }}
                      />
                      {c.isCopied && <Badge variant="default" className="text-[10px] py-0 px-1">Copied</Badge>}
                    </div>
                  </td>
                  <td className="p-4 text-theme-muted">{c.targetType}</td>
                  <td className="p-4 text-theme-muted">{c.educationLevel === 'HIGH_SCHOOL' ? 'High School' : 'University'}</td>
                  <td className="p-4">
                    {c.status === 'REDEEMED' ? (
                      <Badge variant="success">Redeemed</Badge>
                    ) : (
                      <Badge variant="warning">Available</Badge>
                    )}
                  </td>
                  <td className="p-4 text-theme-muted">
                    {c.status === 'REDEEMED' 
                      ? (c.targetType === 'COURSE' || c.targetType === 'COURSE_FILES' ? c.courseTitle : c.lectureTitle) 
                      : '—'}
                  </td>
                  <td className="p-4 text-theme-muted">
                    {c.status === 'REDEEMED' && c.targetType === 'FILE' ? c.attachmentTitle : '—'}
                  </td>
                  <td className="p-4 text-theme-muted">{c.redeemerName ?? '—'}</td>
                  <td className="p-4 text-theme-muted">{new Date(c.createdAt).toLocaleDateString()}</td>
                  <td className="p-4 text-end">
                    <div className="flex items-center justify-end gap-2">
                      {c.status === 'UNUSED' && (
                        <button onClick={() => handleDeactivate(c.id)} className="btn-secondary text-warning-400 hover:text-warning-300 py-1 px-3 text-xs">
                          Deactivate
                        </button>
                      )}
                      <button onClick={() => handleDelete(c.id)} className="btn-secondary text-error-400 hover:text-error-300 py-1 px-2 text-xs" title="Delete Code">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminGenerateCodesModal
        open={genModalOpen}
        onClose={() => setGenModalOpen(false)}
        onGenerated={() => {
          setGenModalOpen(false);
          loadCodes();
        }}
      />
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}

function CopyButton({ text, onCopy }: { text: string; onCopy?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          onCopy?.();
          setTimeout(() => setCopied(false), 1500);
        } catch { /* ignore */ }
      }}
      className="p-1 rounded text-theme-muted hover:text-accent-700 dark:text-accent-300 transition-colors"
      aria-label="Copy code"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-secondary-700 dark:text-secondary-300" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

function AdminGenerateCodesModal({
  open,
  onClose,
  onGenerated,
}: {
  open: boolean;
  onClose: () => void;
  onGenerated: () => void;
}) {
  const [targetType, setTargetType] = useState<'LECTURE' | 'COURSE' | 'FILE' | 'COURSE_FILES'>('LECTURE');
  const [educationLevel, setEducationLevel] = useState<'HIGH_SCHOOL' | 'UNIVERSITY'>('UNIVERSITY');
  const [count, setCount] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [copiedAll, setCopiedAll] = useState(false);

  async function handleGenerate() {
    setBusy(true);
    try {
      const { data } = await api.post('/activation-codes/generate', {
        targetType,
        educationLevel,
        count,
      });
      setGeneratedCodes(data.codes);
    } catch(e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setGeneratedCodes([]);
    setCount(1);
    onClose();
    onGenerated();
  }

  return (
    <Modal open={open} onClose={close} title="Generate Activation Codes">
      {generatedCodes.length > 0 ? (
        <div className="text-center py-4">
          <KeyRound className="w-10 h-10 mx-auto text-gold-700 dark:text-gold-300 mb-3" />
          <p className="text-sm text-theme-muted mb-4">Successfully generated {generatedCodes.length} code(s):</p>
          <div className="space-y-2 max-h-60 overflow-y-auto mb-6 glass rounded-xl p-2 border border-white/[0.04]">
            {generatedCodes.map((c) => (
              <div key={c} className="flex items-center justify-between p-2 rounded-lg bg-theme-card/50">
                <code className="font-mono text-lg font-bold text-gold-200 tracking-wider">{c}</code>
                <CopyButton text={c} />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <button 
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(generatedCodes.join('\n'));
                  setCopiedAll(true);
                  setTimeout(() => setCopiedAll(false), 1500);
                } catch { /* ignore */ }
              }} 
              className="btn-secondary w-full justify-center"
            >
              {copiedAll ? <Check className="w-4 h-4 text-secondary-700 dark:text-secondary-300" /> : <Copy className="w-4 h-4" />}
              {copiedAll ? 'Copied All!' : 'Copy All Codes'}
            </button>
            <button onClick={close} className="btn-primary w-full justify-center">Done</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="label">Code Type</label>
            <select
              className="input bg-theme-card"
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as 'LECTURE' | 'COURSE' | 'FILE' | 'COURSE_FILES')}
            >
              <option value="LECTURE">Lecture</option>
              <option value="COURSE">Full Course</option>
              <option value="FILE">File Attachment</option>
              <option value="COURSE_FILES">Course Files</option>
            </select>
            <p className="text-xs text-theme-muted mt-1">What does this code unlock?</p>
          </div>
          
          <div>
            <label className="label">Target Audience</label>
            <select
              className="input bg-theme-card"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value as 'HIGH_SCHOOL' | 'UNIVERSITY')}
            >
              <option value="HIGH_SCHOOL">High School Student</option>
              <option value="UNIVERSITY">University Student</option>
            </select>
            <p className="text-xs text-theme-muted mt-1">Only students of this type can redeem these codes.</p>
          </div>

          <div>
            <label className="label">Number of Codes to Generate</label>
            <input dir="auto"
              type="number"
              min={1}
              max={100}
              className="input bg-theme-card"
              value={count}
              onChange={(e) => setCount(parseInt(e.target.value) || 1)}
            />
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <button onClick={close} className="btn-ghost">Cancel</button>
            <button onClick={handleGenerate} disabled={busy || count < 1} className="btn-primary">
              <Sparkles className="w-4 h-4" /> {busy ? 'Generating…' : 'Generate'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// --- Admin Courses Page ---
interface CourseRelockRecord {
  id: string;
  createdAt: string;
  actorName: string | null;
  courseAccessRemoved: number;
  lectureAccessRemoved: number;
  fileAccessRemoved: number;
  codesRevoked?: number;
  restoreMode: 'EXACT' | 'FROM_CODES';
  restoredAt: string | null;
}

export function AdminCourses() {
  const { t } = useTranslation();
  const { navigate } = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [createCourseOpen, setCreateCourseOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [restoreModalCourse, setRestoreModalCourse] = useState<Course | null>(null);
  const [relocks, setRelocks] = useState<CourseRelockRecord[]>([]);
  const [relocksLoading, setRelocksLoading] = useState(false);
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();

  const loadCourses = useCallback(async () => {
    try {
      let query = `/courses?`;
      if (search) query += `search=${encodeURIComponent(search)}&`;
      if (statusFilter !== 'All') query += `isPublished=${statusFilter === 'PUBLISHED' ? 'true' : 'false'}&`;
      
      const { data } = await api.get(query).catch(() => ({ data: [] }));
      const fetched = data?.items || data || [];
      setCourses(Array.isArray(fetched) ? fetched : []);
    } catch(e) {
      console.error(e);
      setCourses([]);
    }
    setLoading(false);
  }, [search, statusFilter]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const filtered = Array.isArray(courses) ? courses : []; // Filtering is now handled securely by the backend

  async function handleDelete(courseId: string) {
    const ok = await confirm('Delete Course', 'Are you absolutely sure you want to permanently delete this course and all of its content? This cannot be undone.');
    if (!ok) return;
    setBusy(true);
    try {
      await api.delete(`/courses/${courseId}`);
      await loadCourses();
    } catch(e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function handleRelock(course: Course) {
    const ok = await confirm(
      'Relock Course',
      `Lock "${course.title}" for ALL students?\n\nEvery student will lose access to this course's lectures, videos and files, and must redeem a NEW code to regain access. Previously used codes will not work again.\n\nStudent progress (completed videos, quiz/exam results, view counts) is kept. A snapshot is saved so you can undo an accidental relock via the Restore button.`,
    );
    if (!ok) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/courses/${course.id}/relock`);
      toast.success(
        `Course relocked: ${data.courseAccessRemoved} course, ${data.lectureAccessRemoved} lecture and ${data.fileAccessRemoved} file access grants removed.`,
        { duration: 6000 },
      );
    } catch (e: any) {
      console.error(e);
      toast.error(e?.response?.data?.message || 'Failed to relock course.');
    } finally {
      setBusy(false);
    }
  }

  async function openRestoreModal(course: Course) {
    setRestoreModalCourse(course);
    setRelocks([]);
    setRelocksLoading(true);
    try {
      const { data } = await api.get(`/admin/courses/${course.id}/relocks`);
      setRelocks(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.response?.data?.message || 'Failed to load relock history.');
    } finally {
      setRelocksLoading(false);
    }
  }

  async function handleRestoreRelock(relock: CourseRelockRecord) {
    if (!restoreModalCourse) return;
    const modeNote =
      relock.restoreMode === 'EXACT'
        ? 'This will restore the exact course, lecture and file access snapshot from before this relock.'
        : 'This relock was created before full snapshots were enabled, so access will be reconstructed from the redeemed activation codes that were revoked during this relock.';
    const ok = await confirm(
      'Restore Previous Access',
      `Reopen "${restoreModalCourse.title}" ONLY for the students who were enrolled before this relock?\n\n${modeNote}\n\nStudents who never had access will remain locked out, and any student who already redeemed a new code keeps their new access.`,
    );
    if (!ok) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/course-relocks/${relock.id}/restore`);
      toast.success(
        `Access restored: ${data.courseAccessRestored} course, ${data.lectureAccessRestored} lecture and ${data.fileAccessRestored} file access grants restored.`,
        { duration: 6000 },
      );
      await openRestoreModal(restoreModalCourse);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.response?.data?.message || 'Failed to restore course access.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-theme-text">Course Management</h1>
          <p className="text-sm text-theme-muted mt-1">Manage all platform courses.</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto flex-wrap">
          <select 
            className="input w-full sm:w-auto"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="All">All Visibility</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
          </select>
          <div className="w-full sm:w-64">
            <SearchBox value={search} onChange={setSearch} placeholder="Search courses..." />
          </div>
          <button
            onClick={() => setCreateCourseOpen(true)}
            className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Create Course
          </button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-96" />
      ) : courses.length === 0 ? (
        <EmptyState icon={<BookOpen className="w-8 h-8" />} title="No courses found" description="There are no courses on the platform yet." />
      ) : (
        <div className="glass rounded-2xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm min-w-[800px]">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-theme-muted border-b border-theme-border">
                <th className="p-4 text-start">{t('admin.courses.course')}</th>
                <th className="p-4 text-start">{t('admin.courses.status')}</th>
                <th className="p-4 text-start">{t('admin.courses.instructors')}</th>
                <th className="p-4 text-start">{t('admin.courses.created')}</th>
                <th className="p-4 text-end">{t('admin.courses.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      {c.thumbnailUrl ? (
                        <img src={c.thumbnailUrl} alt="" loading="lazy" className="w-10 h-10 rounded-lg object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-theme-secondary flex items-center justify-center">
                          <BookOpen className="w-4 h-4 text-theme-muted" />
                        </div>
                      )}
                      <div>
                        <Link 
                          to={`/instructor/course/${c.id}`}
                          className="font-bold text-theme-text hover:text-cyan-400 hover:underline transition cursor-pointer"
                        >
                          {c.title}
                        </Link>
                        <div className="text-xs text-theme-muted truncate max-w-[250px]">{c.description || 'No description'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={c.status === 'PUBLISHED' ? 'success' : 'warning'}>{t(`instructor.status.${c.status}`, c.status)}</Badge>
                      {c.type === 'MATERIALS_ONLY' && <Badge variant="default">{t('instructor.materialsOnly')}</Badge>}
                    </div>
                  </td>
                  <td className="p-4 text-theme-muted">
                    {c.instructors?.map((i: CourseInstructor) => i.instructor?.fullName).join(', ') || '—'}
                  </td>
                  <td className="p-4 text-theme-muted">{new Date(c.createdAt ?? '').toLocaleDateString()}</td>
                  <td className="p-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link to={`/instructor/courses/${c.id}`} className="btn-secondary !px-3 !py-1.5 text-xs">
                        <Eye className="w-3.5 h-3.5" />
                        {t('admin.courses.view')}
                      </Link>
                      <Link to={`/instructor/course/${c.id}`} className="btn-secondary !px-3 !py-1.5 text-xs">
                        <Pencil className="w-3.5 h-3.5" />
                        {t('admin.courses.editContent')}
                      </Link>
                      <ActionsMenu
                        label={t('admin.courses.actions')}
                        items={[
                          { label: t('admin.courses.relock'), icon: <Lock className="w-4 h-4" />, onClick: () => handleRelock(c), disabled: busy },
                          { label: t('admin.courses.restoreAccess'), icon: <RotateCcw className="w-4 h-4" />, onClick: () => openRestoreModal(c), disabled: busy },
                          { label: t('admin.courses.delete'), icon: <Trash2 className="w-4 h-4" />, onClick: () => handleDelete(c.id), danger: true, disabled: busy, separated: true },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateCourseModal
        open={createCourseOpen}
        onClose={() => setCreateCourseOpen(false)}
        onCreated={(newCourseId) => {
          setCreateCourseOpen(false);
          navigate(`/instructor/course/${newCourseId}`);
        }}
      />
      <Modal
        open={!!restoreModalCourse}
        onClose={() => setRestoreModalCourse(null)}
        title="Restore Previous Course Access"
        description={
          restoreModalCourse
            ? `Undo an accidental relock on "${restoreModalCourse.title}" by restoring access only for the students who were enrolled before that relock.`
            : ''
        }
        size="lg"
      >
        {relocksLoading ? (
          <div className="py-8 flex justify-center">
            <Spinner />
          </div>
        ) : relocks.length === 0 ? (
          <div className="py-6 text-center text-sm text-theme-muted">
            No relock history found for this course.
          </div>
        ) : (
          <div className="space-y-3">
            {relocks.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl bg-theme-secondary/50 border border-theme-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-theme-text flex items-center gap-2 flex-wrap">
                    <span>{new Date(r.createdAt).toLocaleString()}</span>
                    {r.actorName && (
                      <span className="text-xs font-normal text-theme-muted">by {r.actorName}</span>
                    )}
                    {r.restoredAt ? (
                      <Badge variant="success">
                        Restored {new Date(r.restoredAt).toLocaleDateString()}
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        {r.restoreMode === 'EXACT' ? 'Full Snapshot' : 'Code History Backup'}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-theme-muted">
                    Removed: <strong className="text-theme-text">{r.courseAccessRemoved}</strong> course,{' '}
                    <strong className="text-theme-text">{r.lectureAccessRemoved}</strong> lecture, and{' '}
                    <strong className="text-theme-text">{r.fileAccessRemoved}</strong> file access grants
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center">
                  {r.restoredAt ? (
                    <span className="text-xs text-emerald-400 font-medium">Already restored</span>
                  ) : (
                    <button
                      onClick={() => handleRestoreRelock(r)}
                      disabled={busy}
                      className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore Access
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}

// --- Admin Profile Requests Page ---
export function AdminProfileRequests() {
  const { data: requests, isLoading, refetch } = useQuery({
    queryKey: ['adminProfileRequests'],
    queryFn: async () => {
      const { data } = await api.get('/profile-update-requests');
      return data;
    }
  });

  const handleApprove = async (id: string) => {
    try {
      await api.post(`/profile-update-requests/${id}/approve`);
      toast.success('Profile update approved');
      refetch();
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Failed to approve request');
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt('Optional rejection reason:');
    if (reason === null) return; // Cancelled
    try {
      await api.post(`/profile-update-requests/${id}/reject`, { reason });
      toast.success('Profile update rejected');
      refetch();
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Failed to reject request');
    }
  };

  const handleExportCsv = () => {
    if (!requests || requests.length === 0) {
      toast.error('No requests to export');
      return;
    }
    const headers = ['Student Name', 'Email', 'Current Phone', 'Current Parent Phone', 'Requested Name', 'Requested Phone', 'Requested Parent Phone', 'Status', 'Date'];
    const rows = requests.map((r: any) => [
      r.student?.fullName || '',
      r.student?.email || '',
      r.student?.phoneNumber || '',
      r.student?.parentPhoneNumber || '',
      r.requestedFullName || '',
      r.requestedPhoneNumber || '',
      r.requestedParentPhone || '',
      r.status || '',
      new Date(r.createdAt).toLocaleDateString()
    ]);
    downloadCsv(headers, rows, 'profile_requests.csv');
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link to="#/admin" className="inline-flex items-center text-sm text-theme-muted hover:text-theme-text mb-4 transition-colors">
            <RotateCcw className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Link>
          <h1 className="text-3xl font-display font-bold text-theme-text">Profile Requests</h1>
          <p className="text-theme-muted mt-1">Review student requests to update restricted profile fields.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleExportCsv} className="btn-secondary whitespace-nowrap">
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="glass rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/[0.02]">
              <tr className="text-xs uppercase tracking-wider text-theme-muted border-b border-theme-border">
                <th className="p-4">Student</th>
                <th className="p-4">Current Info</th>
                <th className="p-4">Requested Updates</th>
                <th className="p-4">Status</th>
                <th className="p-4">Date</th>
                <th className="p-4 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center"><Spinner className="w-6 h-6 mx-auto text-theme-muted" /></td>
                </tr>
              ) : !requests || requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-theme-muted">No profile update requests found.</td>
                </tr>
              ) : (
                requests.map((r: any) => (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="p-4 font-medium text-theme-text">{r.student?.fullName}<br/><span className="text-xs text-theme-muted">{r.student?.email}</span></td>
                    <td className="p-4 text-theme-muted text-xs">
                      {r.student?.phoneNumber && <div>Phone: {r.student?.phoneNumber}</div>}
                      {r.student?.parentPhoneNumber && <div>Parent: {r.student?.parentPhoneNumber}</div>}
                    </td>
                    <td className="p-4">
                      {r.requestedFullName && <div className="text-accent-400 text-xs">Name ➔ {r.requestedFullName}</div>}
                      {r.requestedPhoneNumber && <div className="text-accent-400 text-xs">Phone ➔ {r.requestedPhoneNumber}</div>}
                      {r.requestedParentPhone && <div className="text-accent-400 text-xs">Parent ➔ {r.requestedParentPhone}</div>}
                    </td>
                    <td className="p-4">
                      <Badge variant={r.status === 'PENDING' ? 'warning' : r.status === 'APPROVED' ? 'success' : 'error'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="p-4 text-theme-muted">{new Date(r.createdAt).toLocaleDateString()}</td>
                    <td className="p-4 text-end">
                      {r.status === 'PENDING' && (
                        <div className="flex justify-end gap-2">
                          <button onClick={() => handleApprove(r.id)} className="btn-primary py-1 px-3 text-xs">Approve</button>
                          <button onClick={() => handleReject(r.id)} className="btn-secondary text-error-400 hover:text-error-300 py-1 px-3 text-xs">Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- Admin Pending Registrations Page ---
export function AdminPendingUsers() {
  const [educationLevelFilter, setEducationLevelFilter] = useState<string>('ALL');

  const { data: pendingUsers, isLoading, refetch } = useQuery({
    queryKey: ['adminPendingUsers', educationLevelFilter],
    queryFn: async () => {
      let url = '/admin/users?isActive=false&take=1000';
      if (educationLevelFilter !== 'ALL') {
        url += `&educationLevel=${educationLevelFilter}`;
      }
      const { data } = await api.get(url);
      return data.items || [];
    }
  });

  const handleApprove = async (id: string) => {
    try {
      await api.put(`/admin/users/${id}`, { isActive: true });
      toast.success('User approved and activated successfully');
      refetch();
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Failed to approve user');
    }
  };

  const handleReject = async (id: string) => {
    if (!confirm('Are you sure you want to completely delete this pending registration?')) return;
    try {
      await api.delete(`/admin/users/${id}`);
      toast.success('Pending registration deleted');
      refetch();
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Failed to delete registration');
    }
  };

  const handleExport = (type: 'csv' | 'pdf') => {
    if (!pendingUsers || pendingUsers.length === 0) {
      toast.error('No pending registrations to export');
      return;
    }
    const headers = ['معرف المستخدم', 'الاسم بالكامل', 'البريد الإلكتروني', 'رقم الهاتف', 'رقم هاتف ولي الأمر', 'الدور', 'المرحلة الدراسية', 'النظام', 'نظام الدراسة', 'لغة الدراسة', 'الصف', 'الشعبة', 'المسار', 'الجامعة', 'الكلية', 'القسم', 'البرنامج', 'تاريخ الانضمام'];
    const rows = pendingUsers.map((u: any) => [
      u.id || '',
      u.full_name || u.fullName || '',
      u.email || '',
      u.phoneNumber || '',
      u.parentPhoneNumber || '',
      getArabicLabel(u.role),
      getArabicLabel(u.educationLevel),
      getArabicLabel(u.highSchoolSystem),
      getArabicLabel(u.studyMode),
      getArabicLabel(u.studyLanguage),
      getArabicLabel(u.highSchoolGrade),
      getArabicLabel(u.traditionalBranch),
      getArabicLabel(u.baccalaureatePath),
      u.academicUniversity?.nameAr || u.academicUniversity?.nameEn || u.otherUniversityName || u.university || '',
      u.academicFaculty?.nameAr || u.academicFaculty?.nameEn || u.otherFacultyName || u.faculty || '',
      u.academicDepartment?.nameAr || u.academicDepartment?.nameEn || u.otherDepartmentName || u.department || '',
      u.academicProgram?.nameAr || u.academicProgram?.nameEn || u.otherProgramName || u.program || '',
      new Date(u.createdAt || u.created_at).toLocaleDateString('ar-EG')
    ]);
    if (type === 'csv') downloadCsv(headers, rows, 'pending_registrations.csv');
    else printTable(headers, rows, 'تقرير الطلبات المعلقة');
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link to="#/admin" className="inline-flex items-center text-sm text-theme-muted hover:text-theme-text mb-4 transition-colors">
            <RotateCcw className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Link>
          <h1 className="text-3xl font-display font-bold text-theme-text">Pending Registrations</h1>
          <p className="text-theme-muted mt-1">Review, approve, or reject new student registrations.</p>
        </div>
        <div className="flex gap-2 items-center">
          <select 
            value={educationLevelFilter}
            onChange={(e) => setEducationLevelFilter(e.target.value)}
            className="input max-w-xs"
          >
            <option value="ALL">All Students</option>
            <option value="HIGH_SCHOOL">High School</option>
            <option value="UNIVERSITY">University</option>
          </select>
          <div className="flex gap-2">
            <button onClick={() => handleExport('csv')} className="btn-secondary whitespace-nowrap">
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </button>
            <button onClick={() => handleExport('pdf')} className="btn-secondary whitespace-nowrap">
              <Printer className="w-4 h-4 mr-2" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>

      <div className="glass rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-theme-border/50 bg-theme-secondary/30">
                <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Student</th>
                <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Education</th>
                <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Contact</th>
                <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Date</th>
                <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-theme-border/30">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8">
                    <div className="space-y-4">
                      <Skeleton className="h-12 w-full rounded-xl" />
                      <Skeleton className="h-12 w-full rounded-xl" />
                      <Skeleton className="h-12 w-full rounded-xl" />
                    </div>
                  </td>
                </tr>
              ) : pendingUsers?.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12">
                    <EmptyState 
                      icon={<User className="w-8 h-8" />} 
                      title="No pending registrations" 
                      description="All registrations have been reviewed." 
                    />
                  </td>
                </tr>
              ) : (
                pendingUsers?.map((user: any) => (
                  <tr key={user.id} className="hover:bg-theme-secondary/20 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {user.profilePictureUrl ? (
                          <img src={user.profilePictureUrl} alt="" className="w-10 h-10 rounded-full object-cover ring-2 ring-theme-border" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-theme-secondary flex items-center justify-center text-theme-muted">
                            <User className="w-5 h-5" />
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-theme-text text-sm">{user.fullName}</div>
                          <div className="text-xs text-theme-muted mt-0.5">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="default">
                        {user.educationLevel === 'HIGH_SCHOOL' ? 'High School' : 'University'}
                      </Badge>
                      {user.educationLevel === 'HIGH_SCHOOL' && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {user.highSchoolSystem === 'BACCALAUREATE' && <Badge variant="default">Bacc</Badge>}
                          {user.highSchoolSystem === 'TRADITIONAL' && <Badge variant="default">Trad</Badge>}
                          {user.studyMode === 'ONLINE' && <Badge variant="default">Online</Badge>}
                          {user.studyMode === 'CENTER' && <Badge variant="default">Center</Badge>}
                          {user.studyLanguage === 'ARABIC' && <Badge variant="default">AR</Badge>}
                          {user.studyLanguage === 'ENGLISH' && <Badge variant="default">EN</Badge>}
                          {user.highSchoolGrade === 'GRADE_1' && <Badge variant="warning">G1</Badge>}
                          {user.highSchoolGrade === 'GRADE_2' && <Badge variant="warning">G2</Badge>}
                          {user.highSchoolGrade === 'GRADE_3' && <Badge variant="warning">G3</Badge>}
                          {user.traditionalBranch === 'SCIENCE' && <Badge variant="info">Sci</Badge>}
                          {user.traditionalBranch === 'SCIENCE_BIOLOGY' && <Badge variant="info">SciBio</Badge>}
                          {user.traditionalBranch === 'SCIENCE_MATH' && <Badge variant="info">SciMath</Badge>}
                          {user.traditionalBranch === 'LITERARY' && <Badge variant="info">Lit</Badge>}
                          {user.baccalaureatePath === 'MEDICINE_AND_LIFE_SCIENCES' && <Badge variant="info">Med</Badge>}
                          {user.baccalaureatePath === 'ENGINEERING_AND_COMPUTER_SCIENCE' && <Badge variant="info">Eng</Badge>}
                          {user.baccalaureatePath === 'BUSINESS' && <Badge variant="info">Bus</Badge>}
                          {user.baccalaureatePath === 'ARTS_AND_HUMANITIES' && <Badge variant="info">Arts</Badge>}
                        </div>
                      )}
                      {user.educationLevel === 'UNIVERSITY' && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {(user.academicUniversity?.nameEn || user.academicUniversity?.nameAr || user.otherUniversityName) && (
                            <span title={(user.academicUniversity?.nameEn || user.academicUniversity?.nameAr || user.otherUniversityName) || undefined}>
                              <Badge variant="accent">
                                {getAbbreviation(user.academicUniversity?.nameEn || user.academicUniversity?.nameAr || user.otherUniversityName)}
                              </Badge>
                            </span>
                          )}
                          {(user.academicFaculty?.nameEn || user.academicFaculty?.nameAr || user.otherFacultyName) && (
                            <span title={(user.academicFaculty?.nameEn || user.academicFaculty?.nameAr || user.otherFacultyName) || undefined}>
                              <Badge variant="default">
                                {getAbbreviation(user.academicFaculty?.nameEn || user.academicFaculty?.nameAr || user.otherFacultyName)}
                              </Badge>
                            </span>
                          )}
                          {(user.academicDepartment?.nameEn || user.academicDepartment?.nameAr || user.otherDepartmentName) && (
                            <span title={(user.academicDepartment?.nameEn || user.academicDepartment?.nameAr || user.otherDepartmentName) || undefined}>
                              <Badge variant="info">
                                {getAbbreviation(user.academicDepartment?.nameEn || user.academicDepartment?.nameAr || user.otherDepartmentName)}
                              </Badge>
                            </span>
                          )}
                          {(user.academicProgram?.nameEn || user.academicProgram?.nameAr || user.otherProgramName) && (
                            <span title={(user.academicProgram?.nameEn || user.academicProgram?.nameAr || user.otherProgramName) || undefined}>
                              <Badge variant="warning">
                                {getAbbreviation(user.academicProgram?.nameEn || user.academicProgram?.nameAr || user.otherProgramName)}
                              </Badge>
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs text-theme-text">Phone: <span className="font-mono text-theme-muted">{user.phoneNumber || 'N/A'}</span></div>
                      {user.educationLevel === 'HIGH_SCHOOL' && (
                        <div className="text-xs text-theme-text mt-1">Parent: <span className="font-mono text-theme-muted">{user.parentPhoneNumber || 'N/A'}</span></div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-theme-muted whitespace-nowrap">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleApprove(user.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-accent-500 hover:bg-accent-600 rounded-lg transition-colors"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReject(user.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-lg transition-colors border border-transparent hover:border-red-500/20"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminLectureViewers() {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedLectureId, setSelectedLectureId] = useState<string>('');

  const { data: courses = [], isLoading: loadingCourses } = useQuery({
    queryKey: ['admin-courses-list'],
    queryFn: async () => {
      const { data } = await api.get('/courses?take=1000');
      return data.items || [];
    }
  });

  const { data: builderData, isLoading: loadingLectures } = useQuery({
    queryKey: ['admin-course-builder', selectedCourseId],
    queryFn: async () => {
      if (!selectedCourseId) return null;
      const { data } = await api.get(`/courses/${selectedCourseId}/builder`);
      return data;
    },
    enabled: !!selectedCourseId
  });

  // Extract all lectures from chapters
  const lectures = builderData?.chapters?.flatMap((ch: any) => ch.lectures) || [];

  const { data: viewers = [], isLoading: loadingViewers } = useQuery({
    queryKey: ['lecture-viewers', selectedLectureId],
    queryFn: async () => {
      if (!selectedLectureId) return [];
      const { data } = await api.get(`/admin/lectures/${selectedLectureId}/viewers`);
      return data;
    },
    enabled: !!selectedLectureId
  });

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-display font-bold text-theme-text flex items-center gap-2">
          <Search className="w-6 h-6 text-accent-500" />
          Lecture Viewers
        </h1>
        <p className="text-theme-muted mt-1">See exactly which students have opened specific lectures.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-theme-text mb-2">Select Course</label>
          <select
            className="input"
            value={selectedCourseId}
            onChange={(e) => {
              setSelectedCourseId(e.target.value);
              setSelectedLectureId('');
            }}
            disabled={loadingCourses}
          >
            <option value="">{loadingCourses ? 'Loading courses...' : '-- Choose a Course --'}</option>
            {courses.map((c: any) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-theme-text mb-2">Select Lecture</label>
          <select
            className="input"
            value={selectedLectureId}
            onChange={(e) => setSelectedLectureId(e.target.value)}
            disabled={!selectedCourseId || loadingLectures}
          >
            <option value="">{loadingLectures ? 'Loading lectures...' : '-- Choose a Lecture --'}</option>
            {lectures.map((l: any) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>
        </div>
      </div>

      {selectedLectureId && (
        <div className="bg-theme-bg/50 border border-theme-border rounded-2xl overflow-hidden mt-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-theme-secondary/30 border-b border-theme-border">
                  <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Student Name</th>
                  <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Email</th>
                  <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Phone</th>
                  <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Parent Phone</th>
                  <th className="px-6 py-4 text-xs font-semibold text-theme-muted uppercase tracking-wider">Date Opened</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-border/50">
                {loadingViewers ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center">
                      <Spinner className="mx-auto" />
                    </td>
                  </tr>
                ) : viewers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12">
                      <EmptyState 
                        icon={<Search className="w-8 h-8" />} 
                        title="No viewers found" 
                        description="No students have opened this lecture yet." 
                      />
                    </td>
                  </tr>
                ) : (
                  viewers.map((v: any) => (
                    <tr key={v.studentId} className="hover:bg-theme-secondary/20 transition-colors">
                      <td className="px-6 py-4 font-semibold text-theme-text text-sm">{v.fullName}</td>
                      <td className="px-6 py-4 text-sm text-theme-muted">{v.email}</td>
                      <td className="px-6 py-4 text-sm font-mono text-theme-muted">{v.phoneNumber || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm font-mono text-theme-muted">{v.parentPhoneNumber || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm text-theme-muted whitespace-nowrap">
                        {new Date(v.activatedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
