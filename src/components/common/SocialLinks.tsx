import { useTranslation } from 'react-i18next';
import { SOCIAL_URLS, SUPPORT_WHATSAPP, whatsappLink } from '../../lib/social';

type Brand = 'whatsapp' | 'facebook' | 'youtube' | 'instagram';

/** Brand glyphs, drawn on a 24×24 grid in the brand's own color. */
export function BrandIcon({ brand, className = 'w-6 h-6' }: { brand: Brand; className?: string }) {
  switch (brand) {
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#25D366"
            d="M12 2.2a9.8 9.8 0 0 0-8.4 14.85L2.3 21.7l4.8-1.26A9.8 9.8 0 1 0 12 2.2Z"
          />
          <path
            fill="#fff"
            d="M9.1 7.1c-.2-.45-.42-.46-.62-.47h-.53a1 1 0 0 0-.74.35 3.1 3.1 0 0 0-.97 2.31c0 1.36.99 2.68 1.13 2.86.14.19 1.92 3.07 4.75 4.18 2.35.93 2.83.74 3.34.7.51-.05 1.65-.68 1.88-1.33.23-.65.23-1.21.16-1.33-.07-.11-.26-.18-.54-.32-.28-.14-1.65-.82-1.91-.91-.26-.1-.44-.14-.63.14-.19.28-.72.91-.88 1.1-.16.18-.33.21-.6.07-.29-.14-1.19-.44-2.27-1.4a8.5 8.5 0 0 1-1.57-1.96c-.16-.28-.02-.43.12-.57.13-.13.28-.33.42-.49.14-.16.19-.28.28-.47.1-.18.05-.35-.02-.49-.07-.14-.6-1.5-.84-2.04Z"
          />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1877F2" />
          <path
            fill="#fff"
            d="M13.4 21.9v-7.1h2.4l.37-2.8H13.4v-1.78c0-.81.23-1.36 1.39-1.36h1.48V6.36a19.7 19.7 0 0 0-2.16-.11c-2.14 0-3.6 1.3-3.6 3.7V12H8.1v2.8h2.4v7.05c.94.15 1.95.17 2.9.05Z"
          />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="1.5" y="4.5" width="21" height="15" rx="4.5" fill="#FF0000" />
          <path fill="#fff" d="M10 8.6v6.8l5.8-3.4L10 8.6Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ecamp-ig-grad" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#FEDA75" />
              <stop offset="0.35" stopColor="#FA7E1E" />
              <stop offset="0.6" stopColor="#D62976" />
              <stop offset="0.85" stopColor="#962FBF" />
              <stop offset="1" stopColor="#4F5BD5" />
            </linearGradient>
          </defs>
          <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.6" fill="url(#ecamp-ig-grad)" />
          <rect x="6.3" y="6.3" width="11.4" height="11.4" rx="3.6" fill="none" stroke="#fff" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="2.75" fill="none" stroke="#fff" strokeWidth="1.7" />
          <circle cx="16.9" cy="7.1" r="0.95" fill="#fff" />
        </svg>
      );
  }
}

export const SOCIAL_ITEMS: { brand: Brand; name: string; href: (text?: string) => string }[] = [
  { brand: 'whatsapp', name: 'WhatsApp', href: (text) => whatsappLink(SUPPORT_WHATSAPP, text) },
  { brand: 'facebook', name: 'Facebook', href: () => SOCIAL_URLS.facebook },
  { brand: 'youtube', name: 'YouTube', href: () => SOCIAL_URLS.youtube },
  { brand: 'instagram', name: 'Instagram', href: () => SOCIAL_URLS.instagram },
];

/**
 * Round raised buttons that open E.Camp's real pages (and the support WhatsApp).
 * These are links, not sign-in buttons: E.Camp has no social sign-in.
 */
export function SocialLinks({ size = 'md', className = '' }: { size?: 'md' | 'lg'; className?: string }) {
  const { t } = useTranslation();
  const box = size === 'lg' ? 'w-16 h-16' : 'w-12 h-12 sm:w-[52px] sm:h-[52px]';
  const icon = size === 'lg' ? 'w-7 h-7' : 'w-6 h-6';
  return (
    <ul className={`flex items-center justify-center gap-4 sm:gap-5 ${className}`}>
      {SOCIAL_ITEMS.map((s) => {
        const label = s.brand === 'whatsapp' ? t('social.whatsappSupport') : s.name;
        return (
          <li key={s.brand}>
            <a
              href={s.href(s.brand === 'whatsapp' ? t('social.whatsappHello') : undefined)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              title={label}
              className={`neu-btn group rounded-full ${box}`}
            >
              <BrandIcon brand={s.brand} className={`${icon} transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6`} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
