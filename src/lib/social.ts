/** E.Camp's public pages and support line, in one place so every screen links to the same ones. */
export const SUPPORT_WHATSAPP = '201221822703';

export const SOCIAL_URLS = {
  facebook: 'https://www.facebook.com/groups/247564274046300',
  youtube: 'https://www.youtube.com/@e.camp.2020',
  instagram: 'https://www.instagram.com/e_camp2/',
} as const;

/** wa.me link for an Egyptian number written either as 01xxxxxxxxx or 201xxxxxxxxx. */
export function whatsappLink(number: string, text?: string) {
  let digits = number.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `20${digits.slice(1)}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
