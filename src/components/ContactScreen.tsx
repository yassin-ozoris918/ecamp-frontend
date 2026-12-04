import { ArrowUpRight, BookOpen, Copy, HelpCircle, Laptop, Lightbulb, MessageCircle, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { EcampMark } from './common/EcampLogo';
import { BrandIcon } from './common/SocialLinks';
import { SOCIAL_URLS, whatsappLink } from '../lib/social';

/** Per-team colors, written out in full so Tailwind keeps the classes. */
const TONES = {
  accent: {
    icon: 'from-accent-400 to-accent-700 shadow-[0_10px_22px_-8px_rgba(6,182,212,0.8)]',
    glow: 'bg-accent-400/25',
    bar: 'from-accent-400 to-accent-600',
    text: 'text-accent-700 dark:text-accent-300',
  },
  secondary: {
    icon: 'from-secondary-400 to-secondary-700 shadow-[0_10px_22px_-8px_rgba(16,185,129,0.8)]',
    glow: 'bg-secondary-400/25',
    bar: 'from-secondary-400 to-secondary-600',
    text: 'text-secondary-700 dark:text-secondary-300',
  },
  gold: {
    icon: 'from-gold-400 to-warning-600 shadow-[0_10px_22px_-8px_rgba(234,179,8,0.8)]',
    glow: 'bg-gold-400/25',
    bar: 'from-gold-400 to-warning-500',
    text: 'text-warning-700 dark:text-gold-300',
  },
} as const;

export function ContactScreen() {
  const { t } = useTranslation();

  const supportChannels = [
    {
      id: 'tech',
      icon: Laptop,
      title: t('contact.techSupport'),
      description: t('contact.techSupportDesc'),
      phone: '01221822703',
      tone: TONES.accent,
    },
    {
      id: 'academic',
      icon: BookOpen,
      title: t('contact.academicSupport'),
      description: t('contact.academicSupportDesc'),
      phone: '01202617107',
      tone: TONES.secondary,
    },
    {
      id: 'inquiries',
      icon: HelpCircle,
      title: t('contact.inquiries'),
      description: t('contact.inquiriesDesc'),
      phone: '01064763583',
      tone: TONES.gold,
    },
  ];

  const socialLinks = [
    { brand: 'facebook' as const, name: 'Facebook', caption: t('contact.facebookCaption'), href: SOCIAL_URLS.facebook, hover: 'group-hover:text-[#1877F2]' },
    { brand: 'youtube' as const, name: 'YouTube', caption: t('contact.youtubeCaption'), href: SOCIAL_URLS.youtube, hover: 'group-hover:text-[#FF0000]' },
    { brand: 'instagram' as const, name: 'Instagram', caption: t('contact.instagramCaption'), href: SOCIAL_URLS.instagram, hover: 'group-hover:text-[#D62976]' },
  ];

  const copy = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      toast.success(t('contact.copied'));
    } catch {
      /* Clipboard blocked: the number is on screen to copy by hand. */
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-10 sm:space-y-14 pb-6">
      {/* ── Hero ── */}
      <section className="relative overflow-hidden rounded-[2rem] neu-raised px-6 py-10 sm:px-10 sm:py-14 animate-card-in">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -end-24 w-80 h-80 rounded-full bg-accent-400/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -start-20 w-80 h-80 rounded-full bg-[#12298f]/10 dark:bg-[#12298f]/30 blur-3xl" />

        <div className="relative grid items-center gap-10 md:grid-cols-[1.4fr_1fr]">
          <div className="text-center md:text-start stagger">
            <span className="inline-flex items-center gap-2 rounded-full neu-inset px-4 py-1.5 text-xs font-bold text-accent-700 dark:text-accent-300">
              <span className="relative flex w-2 h-2" aria-hidden="true">
                <span className="absolute inset-0 rounded-full bg-accent-400 animate-ping-soft" />
                <span className="relative w-2 h-2 rounded-full bg-accent-500" />
              </span>
              {t('contact.badge')}
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl font-display font-extrabold tracking-tight pb-1 bg-gradient-to-r from-[#12298f] via-accent-700 to-[#1cc0d0] dark:from-white dark:via-accent-200 dark:to-accent-400 bg-clip-text text-transparent">
              {t('contact.title')}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-theme-muted max-w-xl mx-auto md:mx-0 leading-relaxed">
              {t('contact.subtitle')}
            </p>
          </div>

          {/* 3D brand badge with floating chat and phone bubbles */}
          <div aria-hidden="true" className="relative mx-auto w-56 h-56 sm:w-64 sm:h-64">
            <div className="absolute inset-0 rounded-full neu-inset" />
            <div className="absolute inset-6 rounded-full neu-raised flex items-center justify-center animate-float">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white flex items-center justify-center shadow-[inset_0_-6px_12px_rgba(18,41,143,0.12),0_12px_26px_-10px_rgba(18,41,143,0.55)]">
                <EcampMark className="w-20 h-20 sm:w-24 sm:h-24" />
              </div>
            </div>
            <div className="absolute -top-1 end-2 w-14 h-14 rounded-2xl neu-raised-sm flex items-center justify-center animate-float-slow">
              <BrandIcon brand="whatsapp" className="w-7 h-7" />
            </div>
            <div className="absolute bottom-3 -start-2 w-12 h-12 rounded-2xl neu-raised-sm flex items-center justify-center text-accent-600 animate-float [animation-delay:-3s]">
              <Phone className="w-5 h-5" />
            </div>
            <div className="absolute top-1/2 -end-4 w-11 h-11 rounded-full neu-raised-sm flex items-center justify-center text-secondary-600 animate-float-slow [animation-delay:-6s]">
              <MessageCircle className="w-5 h-5" />
            </div>
          </div>
        </div>
      </section>

      {/* ── Support teams ── */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7 stagger">
        {supportChannels.map(({ id, icon: Icon, title, description, phone, tone }) => (
          <article
            key={id}
            className="group relative overflow-hidden rounded-[1.75rem] neu-raised lift-card p-6 sm:p-7 flex flex-col"
          >
            <div aria-hidden="true" className={`pointer-events-none absolute -top-16 -end-16 w-44 h-44 rounded-full blur-3xl opacity-60 transition-opacity duration-500 group-hover:opacity-100 ${tone.glow}`} />
            <div aria-hidden="true" className={`absolute top-0 inset-x-8 h-1 rounded-b-full bg-gradient-to-r ${tone.bar}`} />

            <div className="relative flex items-center gap-4">
              <div className="w-16 h-16 shrink-0 rounded-2xl neu-inset flex items-center justify-center">
                <span className={`w-11 h-11 rounded-xl bg-gradient-to-br text-white flex items-center justify-center transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110 ${tone.icon}`}>
                  <Icon className="w-5 h-5" />
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-display font-bold text-theme-text leading-snug">{title}</h2>
            </div>

            <p className="relative mt-4 text-sm text-theme-muted leading-relaxed flex-1">{description}</p>

            <div className="relative mt-5 flex items-center justify-between gap-2 rounded-2xl neu-inset ps-4 pe-1.5 py-1.5">
              <span dir="ltr" className={`font-mono text-base font-bold tracking-wider ${tone.text}`}>{phone}</span>
              <button
                type="button"
                onClick={() => copy(phone)}
                aria-label={t('contact.copyNumber')}
                title={t('contact.copyNumber')}
                className="neu-btn w-9 h-9 rounded-xl text-theme-muted hover:text-theme-text"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>

            <div className="relative mt-4 grid grid-cols-1 gap-3">
              <a
                href={whatsappLink(phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="neu-btn-primary neu-btn-whatsapp"
              >
                <MessageCircle className="w-4 h-4" />
                {t('contact.chatWhatsApp')}
              </a>
              <a href={`tel:${phone}`} className="neu-btn rounded-full py-3 text-sm">
                <Phone className="w-4 h-4 text-theme-muted" />
                {t('contact.callNow')}
              </a>
            </div>
          </article>
        ))}
      </section>

      <p className="flex items-start sm:items-center justify-center gap-2 text-sm text-theme-muted text-center animate-fade-up">
        <Lightbulb className="w-4 h-4 shrink-0 text-gold-500 mt-0.5 sm:mt-0" aria-hidden="true" />
        <span>{t('contact.tip')}</span>
      </p>

      {/* ── Social ── */}
      <section className="rounded-[2rem] neu-inset px-5 py-10 sm:px-10">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-theme-text">{t('contact.socialMedia')}</h2>
          <p className="mt-2 text-theme-muted">{t('contact.socialMediaDesc')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 stagger">
          {socialLinks.map((s) => (
            <a
              key={s.brand}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group neu-raised lift-card rounded-3xl p-5 flex items-center gap-4 focus:outline-none focus-visible:ring-4 focus-visible:ring-accent-400/40"
            >
              <span className="w-14 h-14 shrink-0 rounded-full neu-raised-sm flex items-center justify-center">
                <BrandIcon brand={s.brand} className="w-7 h-7 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-bold text-theme-text transition-colors ${s.hover}`}>{s.name}</span>
                <span className="block text-xs text-theme-muted mt-0.5">{s.caption}</span>
              </span>
              <ArrowUpRight className="w-5 h-5 shrink-0 text-theme-muted transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
