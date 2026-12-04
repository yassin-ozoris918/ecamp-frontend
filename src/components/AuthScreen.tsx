import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Camera,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserRound,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { generateDeviceFingerprint, isInAppBrowser, warmUpDevice } from '../lib/device';
import { ThemeToggle } from './common/ThemeToggle';
import { LanguageToggle } from './common/LanguageToggle';
import { useTranslation } from 'react-i18next';
import { MaintenanceNotice } from './common/MaintenanceNotice';
import { AcademicDropdowns } from './AcademicDropdowns';
import { DeviceBlockedCard } from './DeviceBlockedCard';
import type { AuthError } from '../lib/auth';
import {
  HighSchoolSystem,
  StudyMode,
  StudyLanguage,
  HighSchoolGrade,
  TraditionalBranch,
  BaccalaureatePath
} from '../lib/types';
import { EcampLogo, EcampMark } from './common/EcampLogo';
import { SupportChat } from './support/SupportChat';
import { SocialLinks } from './common/SocialLinks';
import { SUPPORT_WHATSAPP, whatsappLink } from '../lib/social';

/** Label + soft 3D field with a leading icon (and a chevron for selects). */
function Field({
  id,
  label,
  icon: Icon,
  select,
  hint,
  children,
}: {
  id: string;
  label: string;
  icon?: LucideIcon;
  select?: boolean;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        {children}
        {Icon && <Icon className="neu-field-icon" aria-hidden="true" />}
        {select && (
          <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-4 w-4 h-4 text-theme-muted" aria-hidden="true" />
        )}
      </div>
      {hint}
    </div>
  );
}

/** Show / hide password, sitting at the end of the password field. */
function EyeToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? t('auth.hidePassword') : t('auth.showPassword')}
      aria-pressed={shown}
      className="absolute top-1/2 -translate-y-1/2 end-2.5 p-2 rounded-full text-theme-muted hover:text-accent-600 dark:hover:text-accent-300 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400/50"
    >
      {shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export function AuthScreen() {
  const { signIn, signUp, error, setError } = useAuth();
  const { t } = useTranslation();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localErrorCode, setLocalErrorCode] = useState<string | null>(null);
  const [deviceErrorDetails, setDeviceErrorDetails] = useState<AuthError | null>(null);
  // Signed out because an admin changed or removed this device (set by the API client).
  const [deviceSignout] = useState(() => {
    const code = sessionStorage.getItem('device_signout');
    sessionStorage.removeItem('device_signout');
    return code;
  });
  // Get the device check ready while the student types, so "Sign in" answers faster.
  useEffect(() => {
    warmUpDevice();
  }, []);
  const [showPassword, setShowPassword] = useState(false);
  const [registrationPending, setRegistrationPending] = useState(false);
  const [maintenanceInterrupted, setMaintenanceInterrupted] = useState(() =>
    sessionStorage.getItem('maintenance_interruption') === 'true'
  );

  function handleRegisterTabClick() {
    setMode('register');
    setLocalError(null);
    setLocalErrorCode(null);
    setDeviceErrorDetails(null);
  }

  function handleLoginTabClick() {
    setMode('login');
    setLocalError(null);
    setLocalErrorCode(null);
    setDeviceErrorDetails(null);
  }


  const isMaintenanceActive = maintenanceInterrupted || error?.code === 'MAINTENANCE_MODE';

  const clearMaintenance = () => {
    sessionStorage.removeItem('maintenance_interruption');
    setMaintenanceInterrupted(false);
    setError(null);
    setLocalError(null);
  };

  // login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // register fields
  const [fullName, setFullName] = useState('');
  const [educationLevel, setEducationLevel] = useState<'HIGH_SCHOOL' | 'UNIVERSITY'>('HIGH_SCHOOL');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [parentPhoneNumber, setParentPhoneNumber] = useState('');
  const [profilePictureUrl, setProfilePictureUrl] = useState<string>('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Segmentation fields
  const [highSchoolSystem, setHighSchoolSystem] = useState<HighSchoolSystem | ''>('');
  const [studyMode, setStudyMode] = useState<StudyMode | ''>('');
  const [studyLanguage, setStudyLanguage] = useState<StudyLanguage | ''>('');
  const [highSchoolGrade, setHighSchoolGrade] = useState<HighSchoolGrade | ''>('');
  const [traditionalBranch, setTraditionalBranch] = useState<TraditionalBranch | ''>('');
  const [baccalaureatePath, setBaccalaureatePath] = useState<BaccalaureatePath | ''>('');
  const [universityId, setUniversityId] = useState<string | null>(null);
  const [facultyId, setFacultyId] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [programId, setProgramId] = useState<string | null>(null);
  
  const [otherUniversityName, setOtherUniversityName] = useState<string | null>(null);
  const [otherFacultyName, setOtherFacultyName] = useState<string | null>(null);
  const [otherDepartmentName, setOtherDepartmentName] = useState<string | null>(null);
  const [otherProgramName, setOtherProgramName] = useState<string | null>(null);
  const [hasDepartments, setHasDepartments] = useState(false);
  const [hasPrograms, setHasPrograms] = useState(false);

  const handleAcademicChange = (data: any) => {
    setUniversityId(data.universityId || null);
    setFacultyId(data.facultyId || null);
    setDepartmentId(data.departmentId || null);
    setProgramId(data.programId || null);
    setOtherUniversityName(data.otherUniversityName || null);
    setOtherFacultyName(data.otherFacultyName || null);
    setOtherDepartmentName(data.otherDepartmentName || null);
    setOtherProgramName(data.otherProgramName || null);
  };

  const errMsg = localError ?? error?.message ?? null;
  const isUnrecognizedDevice = Boolean(
    localErrorCode === 'UNRECOGNIZED_DEVICE' ||
    error?.code === 'UNRECOGNIZED_DEVICE' ||
    errMsg === 'auth.errors.unrecognizedDevice' ||
    errMsg === t('auth.errors.unrecognizedDevice') ||
    errMsg === t('auth.unrecognizedDevice') ||
    (errMsg && (
      errMsg.toLowerCase().includes('different device') ||
      errMsg.toLowerCase().includes('unrecognized device') ||
      errMsg.includes('مرتبط بجهاز') ||
      errMsg.includes('جهاز غير مُعرَّف') ||
      errMsg.includes('جهاز مختلف')
    ))
  );

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setLocalError('Image size must be less than 5MB');
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setLocalError('Only JPG, PNG, and WEBP images are allowed');
      return;
    }

    setUploadingAvatar(true);
    setLocalError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/auth/upload-avatar', formData);
      setProfilePictureUrl(data.url);
    } catch (err: any) {
      setLocalError(err.response?.data?.message || 'Failed to upload profile picture');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    setLocalError(null);
    setLocalErrorCode(null);
    setDeviceErrorDetails(null);
    setError(null);
    e.preventDefault();
    setBusy(true);
    try {
      if (isInAppBrowser()) {
        setLocalError(t('auth.errors.inAppBrowserError'));
        setBusy(false);
        return;
      }
      
      if (mode === 'login') {
        const deviceId = generateDeviceFingerprint();
        const { error } = await signIn(email, password, deviceId);
        if (error) {
          if (error.code === 'MAINTENANCE_MODE') {
            setError(error);
          } else {
            setLocalError(error.message);
            setLocalErrorCode(error.code || null);
            if (error.code === 'UNRECOGNIZED_DEVICE' || error.registeredDevice || error.currentDevice) {
              setDeviceErrorDetails(error);
            }
          }
        }
      } else {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
          setLocalError(t('auth.errors.invalidEmail'));
          return;
        }
        
        if (fullName.trim().length < 3) {
          setLocalError(t('auth.errors.nameTooShort'));
          return;
        }
        if (fullName.trim().length > 50) {
          setLocalError(t('auth.errors.nameTooLong'));
          return;
        }

        if (password.length < 8) {
          setLocalError(t('auth.errors.passwordTooShort'));
          return;
        }
        if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          setLocalError(t('auth.errors.passwordCriteria'));
          return;
        }
        const egyptPhoneRegex = /^01[0125][0-9]{8}$/;
        if (!egyptPhoneRegex.test(phoneNumber.trim())) {
          setLocalError(t('auth.errors.invalidPhone'));
          return;
        }
        
        if (educationLevel === 'HIGH_SCHOOL') {
          if (!highSchoolSystem) { setLocalError(t('auth.errors.missingSystem')); return; }
          if (!studyMode) { setLocalError(t('auth.errors.missingMode')); return; }
          if (!studyLanguage) { setLocalError(t('auth.errors.missingLanguage')); return; }
          if (!highSchoolGrade) { setLocalError(t('auth.errors.missingGrade')); return; }
          if (highSchoolSystem === 'TRADITIONAL' && (highSchoolGrade === 'GRADE_2' || highSchoolGrade === 'GRADE_3') && !traditionalBranch) {
            setLocalError(t('auth.errors.missingBranch')); return;
          }
          if (highSchoolSystem === 'BACCALAUREATE' && (highSchoolGrade === 'GRADE_2' || highSchoolGrade === 'GRADE_3') && !baccalaureatePath) {
            setLocalError(t('auth.errors.missingPath')); return;
          }
          if (!parentPhoneNumber.trim()) {
            setLocalError(t('auth.errors.parentPhoneRequired')); return;
          }
          if (!egyptPhoneRegex.test(parentPhoneNumber.trim())) {
            setLocalError(t('auth.errors.invalidParentPhone')); return;
          }
        } else if (educationLevel === 'UNIVERSITY') {
          if (!universityId) { setLocalError(t('auth.errors.missingUniversity')); return; }
          if (universityId === 'other' && (!otherUniversityName || !otherUniversityName.trim())) { setLocalError(t('auth.errors.missingOtherUniversity')); return; }
          if (!facultyId) { setLocalError(t('auth.errors.missingFaculty')); return; }
          if (facultyId === 'other' && (!otherFacultyName || !otherFacultyName.trim())) { setLocalError(t('auth.errors.missingOtherFaculty')); return; }
          if (hasDepartments && !departmentId) { setLocalError(t('auth.errors.missingDepartment')); return; }
          if (hasPrograms && !programId) { setLocalError(t('auth.errors.missingProgram')); return; }
        }

        if (phoneNumber.trim() && parentPhoneNumber.trim() && phoneNumber.trim() === parentPhoneNumber.trim()) {
          setLocalError(t('auth.errors.duplicatePhoneError'));
          return;
        }

        const deviceId = generateDeviceFingerprint();
        const { error, status } = await signUp({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          educationLevel,
          highSchoolSystem: educationLevel === 'HIGH_SCHOOL' ? (highSchoolSystem || undefined) : undefined,
          studyMode: educationLevel === 'HIGH_SCHOOL' ? (studyMode || undefined) : undefined,
          studyLanguage: educationLevel === 'HIGH_SCHOOL' ? (studyLanguage || undefined) : undefined,
          highSchoolGrade: educationLevel === 'HIGH_SCHOOL' ? (highSchoolGrade || undefined) : undefined,
          traditionalBranch: educationLevel === 'HIGH_SCHOOL' ? (highSchoolSystem === 'TRADITIONAL' ? (traditionalBranch || undefined) : undefined) : undefined,
          baccalaureatePath: educationLevel === 'HIGH_SCHOOL' ? (highSchoolSystem === 'BACCALAUREATE' ? (baccalaureatePath || undefined) : undefined) : undefined,
          universityId: educationLevel === 'UNIVERSITY' ? (universityId || undefined) : undefined,
          facultyId: educationLevel === 'UNIVERSITY' ? (facultyId || undefined) : undefined,
          departmentId: educationLevel === 'UNIVERSITY' ? (departmentId || undefined) : undefined,
          programId: educationLevel === 'UNIVERSITY' ? (programId || undefined) : undefined,
          otherUniversityName: educationLevel === 'UNIVERSITY' ? (otherUniversityName?.trim() || undefined) : undefined,
          otherFacultyName: educationLevel === 'UNIVERSITY' ? (otherFacultyName?.trim() || undefined) : undefined,
          otherDepartmentName: educationLevel === 'UNIVERSITY' ? (otherDepartmentName?.trim() || undefined) : undefined,
          otherProgramName: educationLevel === 'UNIVERSITY' ? (otherProgramName?.trim() || undefined) : undefined,
          phoneNumber: phoneNumber.trim(),
          parentPhoneNumber: educationLevel === 'HIGH_SCHOOL' ? (parentPhoneNumber.trim() || undefined) : undefined,
          profilePictureUrl: profilePictureUrl || undefined,
          deviceId,
        });
        if (error) {
          if (error.code === 'MAINTENANCE_MODE') {
            setError(error);
          } else {
            setLocalError(error.message);
            setLocalErrorCode(error.code || null);
            if (error.code === 'UNRECOGNIZED_DEVICE' || error.registeredDevice || error.currentDevice) {
              setDeviceErrorDetails(error);
            }
          }
        } else if (status === 'PENDING_APPROVAL') {
          setRegistrationPending(true);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  // ── Derived booleans ──────────────────────────────────────────────────────
  const showForm =
    mode === 'register' &&
    !isMaintenanceActive &&
    !registrationPending;


  // Same error display as before: the device card when the device check blocked the student,
  // otherwise the plain message. Keyed on the message so a new error shakes in again.
  const errorBlock = isUnrecognizedDevice ? (
    <DeviceBlockedCard email={email} error={deviceErrorDetails ?? error ?? { message: '' }} />
  ) : errMsg ? (
    <div
      key={errMsg}
      role="alert"
      className="mb-5 flex items-start gap-2 rounded-2xl border border-error-500/30 bg-error-500/10 p-3 text-sm text-error-700 dark:text-error-200 animate-shake"
    >
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{errMsg}</span>
    </div>
  ) : null;

  const forgotLink = whatsappLink(SUPPORT_WHATSAPP, t('auth.forgotPasswordWhatsapp', { email: email.trim() || '-' }));
  const showTabs = !isMaintenanceActive && !registrationPending;

  return (
    <div className="auth-page min-h-screen relative overflow-x-clip" style={{ background: 'var(--neu-bg)' }}>
      {/* Soft 3D shapes and brand glows in the background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-28 -start-28 w-72 h-72 rounded-full neu-raised animate-float-slow" />
        <div className="absolute -bottom-40 -end-24 w-[26rem] h-[26rem] rounded-full neu-raised animate-float-slow [animation-delay:-5s]" />
        <div className="hidden lg:block absolute top-[18%] end-[6%] w-20 h-20 rounded-full neu-inset" />
        <div className="hidden lg:block absolute bottom-[14%] start-[44%] w-10 h-10 rounded-full neu-raised animate-float [animation-delay:-2s]" />
        <div className="absolute top-0 end-0 w-[38rem] h-[38rem] rounded-full bg-accent-400/15 dark:bg-accent-500/10 blur-[130px] translate-x-1/3 -translate-y-1/3 rtl:-translate-x-1/3" />
        <div className="absolute bottom-0 start-0 w-[34rem] h-[34rem] rounded-full bg-[#12298f]/10 dark:bg-[#12298f]/25 blur-[130px] -translate-x-1/3 translate-y-1/3 rtl:translate-x-1/3" />
      </div>

      <div className="absolute top-4 end-4 z-50 flex items-center gap-2">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <SupportChat signedIn={false} />

      <div className="relative z-10 min-h-screen flex flex-col lg:flex-row">
        {/* ── Brand panel ── */}
        <aside className="lg:w-1/2 lg:sticky lg:top-0 lg:h-screen flex flex-col items-center justify-center px-6 pt-20 pb-4 lg:p-12">
          <div className="w-full max-w-[20rem] sm:max-w-md lg:max-w-[40rem] [perspective:1400px] animate-fade-up">
            <div className="animate-float">
              <div className="neu-raised rounded-[1.75rem] lg:rounded-[2.25rem] p-2 lg:p-3 transition-transform duration-700 ease-out lg:[transform:rotateY(-9deg)_rotateX(5deg)] lg:rtl:[transform:rotateY(9deg)_rotateX(5deg)] lg:hover:![transform:none]">
                <img
                  src="/ecamp-banner.png"
                  alt="E.Camp"
                  className="w-full h-auto rounded-[1.35rem] lg:rounded-[1.75rem]"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 lg:mt-12 text-center max-w-lg animate-fade-up" style={{ animationDelay: '200ms' }}>
            <h2 className="text-2xl lg:text-4xl font-display font-extrabold tracking-tight mb-3 bg-gradient-to-r from-[#12298f] via-accent-700 to-[#1cc0d0] dark:from-white dark:via-accent-200 dark:to-accent-400 bg-clip-text text-transparent pb-1">
              {t('auth.heroTitle')}
            </h2>
            <p className="hidden sm:block text-theme-muted text-base lg:text-lg leading-relaxed">
              {t('auth.heroDesc')}
            </p>
          </div>
        </aside>

        {/* ── Form panel ── */}
        <main className="lg:w-1/2 flex items-start lg:items-center justify-center px-4 pb-24 pt-4 sm:px-6 lg:p-10">
          {isMaintenanceActive ? (
            <div className="auth-card neu-raised w-full max-w-md rounded-[28px] animate-card-in">
              <MaintenanceNotice onCheckStatus={clearMaintenance} />
            </div>
          ) : (
            <div
              className={`auth-card neu-raised w-full rounded-[28px] p-5 sm:p-8 animate-card-in transition-[max-width] duration-500 ease-out ${
                mode === 'register' && !registrationPending ? 'max-w-xl' : 'max-w-md'
              }`}
            >
              {/* Sign in / Create account switch with a sliding thumb */}
              {showTabs && (
                <div role="tablist" className="relative grid grid-cols-2 p-1.5 mb-7 rounded-full neu-inset">
                  <span
                    aria-hidden="true"
                    className={`absolute top-1.5 bottom-1.5 start-1.5 w-[calc(50%-6px)] rounded-full bg-gradient-to-br from-accent-400 via-[#1cc0d0] to-accent-700 shadow-[0_8px_18px_-6px_rgba(28,192,208,0.75)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                      mode === 'register' ? 'translate-x-full rtl:-translate-x-full' : 'translate-x-0'
                    }`}
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={handleLoginTabClick}
                    className={`relative z-10 py-2.5 rounded-full text-sm font-bold transition-colors duration-300 ${mode === 'login' ? 'text-white' : 'text-theme-muted hover:text-theme-text'}`}
                  >
                    {t('auth.signIn')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    onClick={handleRegisterTabClick}
                    className={`relative z-10 py-2.5 rounded-full text-sm font-bold transition-colors duration-300 ${mode === 'register' ? 'text-white' : 'text-theme-muted hover:text-theme-text'}`}
                  >
                    {t('auth.createAccount')}
                  </button>
                </div>
              )}

              {registrationPending ? (
                /* ── Registration sent, waiting for approval ── */
                <div className="text-center animate-swap-in">
                  <div className="mx-auto mb-6 w-28 h-28 rounded-full neu-inset flex items-center justify-center">
                    <EcampLogo size="xl" className="!w-20 !h-20 !rounded-full" />
                  </div>
                  <h3 className="text-2xl font-display font-bold text-theme-text mb-4">
                    {t('auth.registrationPendingTitle', 'Registration Successful!')}
                  </h3>
                  <p className="text-theme-muted mb-8 leading-relaxed">
                    {t('auth.registrationPendingMessage', 'Your account is currently under review by our administration team. You will be granted access once your details have been verified.')}
                  </p>
                  <button
                    onClick={() => { setRegistrationPending(false); setMode('login'); }}
                    className="neu-btn-primary"
                  >
                    {t('auth.backToLogin', 'Back to Login')}
                  </button>
                </div>
              ) : mode === 'login' ? (
                /* ── SIGN IN ── */
                <div key="login" className="animate-swap-in">
                  <div className="text-center mb-6">
                    <div className="mx-auto mb-4 w-[88px] h-[88px] rounded-full neu-inset p-2">
                      <div className="w-full h-full rounded-full neu-raised-sm flex items-center justify-center !bg-white">
                        <EcampMark className="w-12 h-12" title="E.Camp" />
                      </div>
                    </div>
                    <h2 className="text-2xl sm:text-[1.7rem] font-display font-extrabold text-theme-text">{t('auth.welcomeBack')}</h2>
                    <p className="text-sm text-theme-muted mt-1">{t('auth.welcomeBackDesc')}</p>
                  </div>

                  {deviceSignout && !isUnrecognizedDevice && (
                    <div className="mb-4 rounded-2xl border border-accent-500/30 bg-accent-500/10 p-3 text-sm text-accent-800 dark:text-accent-200">
                      {deviceSignout === 'BROWSER_SIGNED_OUT' ? t('deviceBlock.browserSignedOut') : t('deviceBlock.signedOut')}
                    </div>
                  )}

                  {errorBlock}

                  <form onSubmit={handleSubmit} className="space-y-5 stagger" noValidate>
                    <Field id="login-email" label={t('auth.email')} icon={Mail}>
                      <input dir="auto"
                        id="login-email"
                        type="email"
                        className="neu-field"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        disabled={busy}
                        autoComplete="email"
                      />
                    </Field>
                    <Field
                      id="login-password"
                      label={t('auth.password')}
                      icon={Lock}
                      hint={
                        <div className="mt-2.5 flex justify-end">
                          <a
                            href={forgotLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-accent-700 dark:text-accent-300 hover:underline underline-offset-4"
                          >
                            {t('auth.forgotPassword')}
                          </a>
                        </div>
                      }
                    >
                      <input dir="auto"
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        className="neu-field"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={busy}
                        autoComplete="current-password"
                      />
                      <EyeToggle shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                    </Field>

                    <div className="pt-1">
                      <button type="submit" disabled={busy} className="neu-btn-primary">
                        {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-label={t('common.loading')} /> : t('auth.signIn')}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                /* ── CREATE ACCOUNT ── */
                showForm && (
                  <div key="register" className="animate-swap-in">
                    <div className="text-center mb-6">
                      {/* Profile picture: the round slot at the top of the card */}
                      <div className="relative mx-auto mb-4 w-[88px] h-[88px]">
                        <div className="w-full h-full rounded-full neu-inset p-1.5">
                          <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center" style={{ background: 'var(--neu-surface)' }}>
                            {profilePictureUrl ? (
                              <img src={profilePictureUrl} alt="Avatar" className="w-full h-full object-cover" />
                            ) : (
                              <UserRound className="w-9 h-9 text-theme-muted" aria-hidden="true" />
                            )}
                          </div>
                        </div>
                        <label
                          title={t('auth.avatar')}
                          className="absolute -bottom-0.5 -end-0.5 w-9 h-9 rounded-full flex items-center justify-center text-white cursor-pointer bg-gradient-to-br from-accent-400 to-accent-700 shadow-[0_6px_14px_-4px_rgba(28,192,208,0.8)] ring-4 ring-[var(--neu-surface)] hover:scale-110 active:scale-95 transition-transform focus-within:ring-accent-300"
                        >
                          <span className="sr-only">{t('auth.avatar')}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={handleAvatarUpload}
                            disabled={uploadingAvatar}
                          />
                          {uploadingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                        </label>
                      </div>
                      <h2 className="text-2xl sm:text-[1.7rem] font-display font-extrabold text-theme-text">{t('auth.joinEcamp')}</h2>
                      <p className="text-sm text-theme-muted mt-1">{t('auth.joinEcampDesc')}</p>
                      <a
                        href={import.meta.env.VITE_REGISTRATION_HELP_URL || 'https://www.facebook.com/'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="neu-btn mt-4 rounded-full px-4 py-2 text-xs text-accent-700 dark:text-accent-300"
                      >
                        <Video className="w-4 h-4" />
                        {t('auth.needHelpRegistering', 'Need help registering?')}
                      </a>
                    </div>

                    {errorBlock}

                    <form onSubmit={handleSubmit} className="space-y-5 stagger" noValidate>
                      <Field id="reg-name" label={t('auth.fullName')} icon={User}>
                        <input dir="auto"
                          id="reg-name"
                          type="text"
                          required
                          className="neu-field"
                          value={fullName}
                          onChange={(e) => { setFullName(e.target.value); }}
                          disabled={busy}
                          autoComplete="name"
                        />
                      </Field>

                      <Field id="reg-level" label={t('auth.educationLevel')} icon={GraduationCap} select>
                        <select
                          id="reg-level"
                          className="neu-field"
                          value={educationLevel}
                          onChange={(e) => { setEducationLevel(e.target.value as 'HIGH_SCHOOL' | 'UNIVERSITY'); }}
                          disabled={busy}
                        >
                          <option value="HIGH_SCHOOL">{t('auth.highSchool')}</option>
                          <option value="UNIVERSITY">{t('auth.university')}</option>
                        </select>
                      </Field>

                      {educationLevel === 'HIGH_SCHOOL' && (
                        <div className="space-y-4 p-4 sm:p-5 rounded-3xl neu-raised-sm animate-swap-in">
                          <h3 className="flex items-center gap-2 font-bold text-theme-text">
                            <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-accent-400 to-[#12298f]" aria-hidden="true" />
                            {t('auth.academicDetails', 'Academic Details')}
                          </h3>

                          <Field id="reg-system" label={t('auth.highSchoolSystem', 'Educational System')} select>
                            <select id="reg-system" className="neu-field neu-field-noicon" value={highSchoolSystem}
                              onChange={(e) => { setHighSchoolSystem(e.target.value as HighSchoolSystem); }}
                              disabled={busy}>
                              <option value="">{t('auth.selectSystem', 'Select System')}</option>
                              <option value="TRADITIONAL">{t('auth.systemTraditional', 'Traditional Secondary')}</option>
                              <option value="BACCALAUREATE">{t('auth.systemBaccalaureate', 'Egyptian Baccalaureate')}</option>
                            </select>
                          </Field>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Field id="reg-mode" label={t('auth.studyMode', 'Study Mode')} select>
                              <select id="reg-mode" className="neu-field neu-field-noicon" value={studyMode}
                                onChange={(e) => { setStudyMode(e.target.value as StudyMode); }}
                                disabled={busy}>
                                <option value="">{t('auth.selectMode', 'Select Mode')}</option>
                                <option value="ONLINE">{t('auth.modeOnline', 'Online')}</option>
                                <option value="CENTER">{t('auth.modeCenter', 'Center')}</option>
                              </select>
                            </Field>
                            <Field id="reg-lang" label={t('auth.studyLanguage', 'Study Language')} select>
                              <select id="reg-lang" className="neu-field neu-field-noicon" value={studyLanguage}
                                onChange={(e) => { setStudyLanguage(e.target.value as StudyLanguage); }}
                                disabled={busy}>
                                <option value="">{t('auth.selectLanguage', 'Select Language')}</option>
                                <option value="ARABIC">{t('auth.langArabic', 'Arabic')}</option>
                                <option value="ENGLISH">{t('auth.langEnglish', 'English')}</option>
                              </select>
                            </Field>
                          </div>

                          <Field id="reg-grade" label={t('auth.grade', 'Grade')} select>
                            <select id="reg-grade" className="neu-field neu-field-noicon" value={highSchoolGrade}
                              onChange={(e) => { setHighSchoolGrade(e.target.value as HighSchoolGrade); }}
                              disabled={busy}>
                              <option value="">{t('auth.selectGrade', 'Select Grade')}</option>
                              <option value="GRADE_1">{t('auth.grade1', 'Grade 1')}</option>
                              <option value="GRADE_2">{t('auth.grade2', 'Grade 2')}</option>
                              <option value="GRADE_3">{t('auth.grade3', 'Grade 3')}</option>
                            </select>
                          </Field>

                          {highSchoolSystem === 'TRADITIONAL' && (highSchoolGrade === 'GRADE_2' || highSchoolGrade === 'GRADE_3') && (
                            <Field id="reg-branch" label={t('auth.branch', 'Branch')} select>
                              <select id="reg-branch" className="neu-field neu-field-noicon" value={traditionalBranch}
                                onChange={(e) => { setTraditionalBranch(e.target.value as TraditionalBranch); }}
                                disabled={busy}>
                                <option value="">{t('auth.selectBranch', 'Select Branch')}</option>
                                {highSchoolGrade === 'GRADE_2' && (
                                  <>
                                    <option value="SCIENCE">{t('auth.branchScience', 'Science')}</option>
                                    <option value="LITERARY">{t('auth.branchLiterary', 'Literary')}</option>
                                  </>
                                )}
                                {highSchoolGrade === 'GRADE_3' && (
                                  <>
                                    <option value="SCIENCE_BIOLOGY">{t('auth.branchScienceBiology', 'Science Biology (علمي علوم)')}</option>
                                    <option value="SCIENCE_MATH">{t('auth.branchScienceMath', 'Science Math (علمي رياضة)')}</option>
                                    <option value="LITERARY">{t('auth.branchLiterary', 'Literary')}</option>
                                  </>
                                )}
                              </select>
                            </Field>
                          )}

                          {highSchoolSystem === 'BACCALAUREATE' && (highSchoolGrade === 'GRADE_2' || highSchoolGrade === 'GRADE_3') && (
                            <Field id="reg-path" label={t('auth.path', 'Path')} select>
                              <select id="reg-path" className="neu-field neu-field-noicon" value={baccalaureatePath}
                                onChange={(e) => { setBaccalaureatePath(e.target.value as BaccalaureatePath); }}
                                disabled={busy}>
                                <option value="">{t('auth.selectPath', 'Select Path')}</option>
                                <option value="MEDICINE_AND_LIFE_SCIENCES">{t('auth.pathMedicine', 'Medicine & Life Sciences')}</option>
                                <option value="ENGINEERING_AND_COMPUTER_SCIENCE">{t('auth.pathEngineering', 'Engineering & Computer Science')}</option>
                                <option value="BUSINESS">{t('auth.pathBusiness', 'Business')}</option>
                                <option value="ARTS_AND_HUMANITIES">{t('auth.pathArts', 'Arts & Humanities')}</option>
                              </select>
                            </Field>
                          )}
                        </div>
                      )}

                      {educationLevel === 'UNIVERSITY' && (
                        <div className="space-y-4 p-4 sm:p-5 rounded-3xl neu-raised-sm animate-swap-in">
                          <h3 className="flex items-center gap-2 font-bold text-theme-text">
                            <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-accent-400 to-[#12298f]" aria-hidden="true" />
                            {t('auth.academicDetails', 'Academic Details')}
                          </h3>
                          <AcademicDropdowns
                            universityId={universityId}
                            facultyId={facultyId}
                            departmentId={departmentId}
                            programId={programId}
                            otherUniversityName={otherUniversityName}
                            otherFacultyName={otherFacultyName}
                            otherDepartmentName={otherDepartmentName}
                            otherProgramName={otherProgramName}
                            onChange={handleAcademicChange}
                            onAvailabilityChange={(hd, hp) => {
                              setHasDepartments(hd);
                              setHasPrograms(hp);
                            }}
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field id="reg-phone" label={t('auth.phoneNumber')} icon={Phone}>
                          <input dir="auto"
                            id="reg-phone"
                            className="neu-field"
                            value={phoneNumber}
                            onChange={(e) => { setPhoneNumber(e.target.value); }}
                            required
                            type="tel"
                            autoComplete="tel"
                            disabled={busy}
                          />
                        </Field>
                        {educationLevel === 'HIGH_SCHOOL' && (
                          <Field id="reg-parent-phone" label={t('auth.parentPhoneNumber')} icon={Users}>
                            <input dir="auto"
                              id="reg-parent-phone"
                              className="neu-field"
                              value={parentPhoneNumber}
                              onChange={(e) => { setParentPhoneNumber(e.target.value); }}
                              placeholder="01xxxxxxxxx"
                              disabled={busy}
                              type="tel"
                              autoComplete="tel-national"
                            />
                          </Field>
                        )}
                      </div>

                      <Field id="reg-email" label={t('auth.email')} icon={Mail}>
                        <input dir="auto"
                          id="reg-email"
                          type="email"
                          className="neu-field"
                          value={email}
                          onChange={(e) => { setEmail(e.target.value); }}
                          required
                          disabled={busy}
                          autoComplete="email"
                        />
                      </Field>
                      <Field
                        id="reg-password"
                        label={t('auth.password')}
                        icon={Lock}
                        hint={<p className="text-xs text-theme-muted mt-2 ps-1">{t('auth.passwordHint')}</p>}
                      >
                        <input dir="auto"
                          id="reg-password"
                          type={showPassword ? "text" : "password"}
                          className="neu-field"
                          value={password}
                          onChange={(e) => { setPassword(e.target.value); }}
                          required
                          disabled={busy}
                          autoComplete="new-password"
                        />
                        <EyeToggle shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                      </Field>

                      <div className="pt-1">
                        <button type="submit" disabled={busy} className="neu-btn-primary">
                          {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-label={t('common.loading')} /> : t('auth.createAccount')}
                        </button>
                      </div>
                    </form>

                    <p className="mt-5 flex items-start gap-2 rounded-2xl neu-inset p-3 text-xs text-theme-muted leading-relaxed">
                      <ShieldCheck className="w-4 h-4 shrink-0 text-accent-600 dark:text-accent-300" aria-hidden="true" />
                      <span>{t('auth.deviceBinding')}</span>
                    </p>
                  </div>
                )
              )}

              {/* Real E.Camp pages and the support WhatsApp (links, not social sign-in) */}
              <div className="mt-7">
                <div className="flex items-center gap-3 mb-5">
                  <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-transparent to-theme-border" />
                  <span className="text-xs text-theme-muted whitespace-nowrap">{t('auth.reachUs')}</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-l from-transparent to-theme-border" />
                </div>
                <SocialLinks />
              </div>

              <p className="mt-6 text-center text-xs font-semibold text-accent-700 dark:text-accent-300">
                ⚡ {t('common.developedBy')}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
