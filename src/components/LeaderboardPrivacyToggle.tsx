import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EyeOff } from 'lucide-react';
import { client } from '../lib/api';
import { useAuth } from '../lib/authContext';

/**
 * "Hide me from the leaderboard" switch for students. Saves at once and keeps the signed-in
 * profile in step, then tells the parent the new value (e.g. so the leaderboard reloads).
 */
export function LeaderboardPrivacyToggle({
  hidden,
  onChange,
  compact = false,
}: {
  hidden: boolean;
  onChange?: (hidden: boolean) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { refetchProfile } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    const next = !hidden;
    setSaving(true);
    setError(null);
    try {
      const res = await client.patch<{ hideFromLeaderboard: boolean }>(
        '/gamification/leaderboard-visibility',
        { hideFromLeaderboard: next },
      );
      onChange?.(res?.hideFromLeaderboard ?? next);
      refetchProfile().catch(() => {});
    } catch {
      setError(t('leaderboardPrivacy.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={compact ? '' : 'space-y-2'}>
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-accent-500/10 flex items-center justify-center text-accent-700 dark:text-accent-300">
          <EyeOff className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p id="lb-privacy-label" className="font-semibold text-theme-text">
            {t('leaderboardPrivacy.label')}
          </p>
          <p id="lb-privacy-desc" className="text-sm text-theme-muted mt-0.5">
            {hidden ? t('leaderboardPrivacy.onHint') : t('leaderboardPrivacy.offHint')}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={hidden}
          aria-labelledby="lb-privacy-label"
          aria-describedby="lb-privacy-desc"
          disabled={saving}
          onClick={toggle}
          className={`relative shrink-0 mt-1 inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 disabled:opacity-60 ${
            hidden ? 'bg-accent-500' : 'bg-neutral-400/40'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              hidden ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
            }`}
          />
        </button>
      </div>
      {error && <p className="text-sm text-error-400" role="alert">{error}</p>}
    </div>
  );
}
