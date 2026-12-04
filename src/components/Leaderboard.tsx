import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trophy, Flame, Star, Crown, Medal, EyeOff } from 'lucide-react';
import { api, client } from '../lib/api';
import { useAuth } from '../lib/authContext';
import type { LeaderboardEntry } from '../lib/types';
import { Skeleton } from './ui';
import { LeaderboardPrivacyToggle } from './LeaderboardPrivacyToggle';

export function Leaderboard() {
  const { profile } = useAuth();
  const { t } = useTranslation();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const isStudent = profile?.role === 'STUDENT';
  // The student's own leaderboard setting and private rank (from my-stats).
  const [mine, setMine] = useState<{ hidden: boolean; rank: number | null; xp: number } | null>(null);

  const loadMine = useCallback(async () => {
    if (!isStudent) return;
    const s = await client
      .get<{ xp: number; rank: number | null; hideFromLeaderboard?: boolean }>('/gamification/my-stats')
      .catch(() => null);
    if (s && typeof s === 'object') setMine({ hidden: !!s.hideFromLeaderboard, rank: s.rank ?? null, xp: s.xp ?? 0 });
  }, [isStudent]);

  const loadBoard = useCallback(async () => {
    try {
      const { data } = await api.get('/gamification/leaderboard');
      // The backend returns rank natively or just an array ordered by xp.
      // Let's add rank based on index.
      // The API sends camelCase (fullName, streakDays); the screen uses full_name / streak_days.
      const mapped = (Array.isArray(data) ? data : []).map((d: any, i: number) => ({
        ...d,
        full_name: d.full_name ?? d.fullName ?? '',
        streak_days: d.streak_days ?? d.streakDays ?? 0,
        rank: i + 1,
      }));
      setEntries(mapped);
    } catch (e) {
      console.error(e);
      setEntries([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadBoard();
    loadMine();
  }, [loadBoard, loadMine]);

  const onPrivacyChange = (hidden: boolean) => {
    setMine((m) => (m ? { ...m, hidden } : m));
    loadBoard();
    loadMine();
  };

  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div className="space-y-8 animate-fade-up">
      <div>
        <h1 className="text-3xl font-display font-bold text-theme-text flex items-center gap-3">
          <Trophy className="w-7 h-7 text-gold-400" />
          {t('leaderboard.title')}
        </h1>
        <p className="text-sm text-theme-muted mt-1">{t('leaderboard.subtitle')}</p>
      </div>

      {isStudent && mine && (
        <div className={`glass rounded-2xl p-5 space-y-4 ${mine.hidden ? 'border border-accent-500/30' : ''}`}>
          {mine.hidden && (
            <div className="flex items-start gap-3 text-sm">
              <EyeOff className="w-4 h-4 mt-0.5 shrink-0 text-accent-700 dark:text-accent-300" />
              <p className="text-theme-text">
                {t('leaderboardPrivacy.hiddenNotice')}{' '}
                {mine.rank != null && (
                  <span className="font-semibold">
                    {t('leaderboardPrivacy.privateRank', { rank: mine.rank, xp: mine.xp.toLocaleString() })}
                  </span>
                )}
              </p>
            </div>
          )}
          <LeaderboardPrivacyToggle hidden={mine.hidden} onChange={onPrivacyChange} />
        </div>
      )}

      {/* Podium */}
      {loading ? (
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}
        </div>
      ) : podium.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center text-theme-muted">
          {t('leaderboard.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {/* Reorder: 2nd, 1st, 3rd */}
          {[1, 0, 2].map((idx) => {
            const entry = podium[idx];
            if (!entry) return <div key={idx} />;
            const isFirst = idx === 0;
            const isSecond = idx === 1;
            return (
              <div
                key={entry.id}
                className={`glass rounded-2xl p-4 text-center flex flex-col items-center justify-end ${
                  isFirst ? 'sm:pt-8 pb-6' : 'pt-4 pb-4'
                } ${isFirst ? 'border-gold-500/30 order-2' : isSecond ? 'order-1' : 'order-3'}`}
              >
                <div className="relative mb-2">
                  {entry.profilePictureUrl ? (
                    <img
                      src={entry.profilePictureUrl}
                      alt={entry.full_name}
                      className={`w-12 h-12 sm:w-16 sm:h-16 rounded-full object-cover ${
                        isFirst ? 'ring-4 ring-gold-400 shadow-glow-gold' : 
                        isSecond ? 'ring-4 ring-neutral-400' : 'ring-4 ring-amber-700'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center ${
                        isFirst
                          ? 'bg-gradient-to-br from-gold-400 to-gold-600 text-white shadow-glow-gold'
                          : isSecond
                            ? 'bg-gradient-to-br from-neutral-300 to-neutral-500 text-white'
                            : 'bg-gradient-to-br from-amber-600 to-amber-800 text-theme-text'
                      }`}
                    >
                      <span className="font-bold text-xl">{entry.full_name?.charAt(0).toUpperCase()}</span>
                    </div>
                  )}
                  <div className={`absolute -bottom-2 -right-2 w-7 h-7 rounded-full flex items-center justify-center ${
                    isFirst ? 'bg-gold-500 text-white' : 
                    isSecond ? 'bg-neutral-500 text-white' : 'bg-amber-700 text-white'
                  }`}>
                    {isFirst ? <Crown className="w-4 h-4" /> : <Medal className="w-4 h-4" />}
                  </div>
                </div>
                <p className="font-semibold text-theme-text text-xs sm:text-sm truncate max-w-full">
                  {entry.full_name}
                </p>
                <p className="text-gold-700 dark:text-gold-300 font-bold text-lg sm:text-xl">{entry.xp.toLocaleString()} {t('leaderboard.xp')}</p>
                <p className="text-[10px] uppercase tracking-wider text-theme-muted">{t('leaderboard.rank', { rank: entry.rank })}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Remaining list */}
      <div className="glass rounded-2xl overflow-hidden">
        <div className="divide-y divide-white/[0.04]">
          {rest.map((entry) => {
            const isMe = entry.id === profile?.id;
            return (
              <div
                key={entry.id}
                className={`flex items-center gap-4 p-4 ${isMe ? 'bg-accent-500/5' : ''}`}
              >
                <div className="w-8 text-center font-display font-bold text-theme-muted">
                  {entry.rank}
                </div>
                {entry.profilePictureUrl ? (
                  <img
                    src={entry.profilePictureUrl}
                    alt={entry.full_name}
                    className="w-10 h-10 rounded-full object-cover border border-white/[0.1]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-accent-500 to-secondary-500 flex items-center justify-center text-white font-bold">
                    {entry.full_name?.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-theme-text truncate">
                    {entry.full_name} {isMe && <span className="text-accent-700 dark:text-accent-300 text-xs">{t('leaderboard.you')}</span>}
                  </p>
                  <div className="flex items-center gap-3 text-xs text-theme-muted mt-0.5">
                    <span className="flex items-center gap-1">
                      <Flame className="w-3 h-3 text-orange-400" />
                      {t('leaderboard.streak', { count: entry.streak_days })}
                    </span>
                  </div>
                </div>
                <div className="text-end">
                  <p className="font-bold text-gold-700 dark:text-gold-300 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {entry.xp.toLocaleString()}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-theme-muted">{t('leaderboard.xp')}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
