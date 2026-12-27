import { timeZoneName } from '../src/core/schedule';
import { readableOn } from '../src/core/style';
import type { Language } from '../src/core/types';

export type MailKind = 'confirm' | 'remind' | 'follow';

export interface MailText {
  enabled: boolean;
  subject: string;
  /** May contain {name}, {title}, {time}, {link} and {giveaway}. */
  text: string;
}

/** Emails around a webinar. They stay on the server: a viewer never receives these settings. */
export interface Mails {
  confirm: MailText;
  /** `minutes` before the session. */
  remind: MailText & { minutes: number };
  /** `hours` after the start of the session. */
  follow: MailText & { hours: number };
}

export type MailInput = { [K in MailKind]?: Partial<Mails[K]> };

export const MAIL_KINDS: MailKind[] = ['confirm', 'remind', 'follow'];

const DEFAULTS: Record<Language, Mails> = {
  en: {
    confirm: { enabled: false, subject: 'You are registered: {title}', text: 'Hi {name},\n\nYour seat for {title} is reserved.\n\nWhen: {time}\n\n{link}\n\nThe button knows who you are, so you do not have to register again.\n\n{giveaway}' },
    remind: { enabled: false, minutes: 60, subject: 'Starts soon: {title}', text: 'Hi {name},\n\n{title} starts soon.\n\nWhen: {time}\n\n{link}' },
    follow: { enabled: false, hours: 24, subject: 'About {title}', text: 'Hi {name},\n\nThank you for registering for {title}. With this button you go back to the webinar:\n\n{link}\n\n{giveaway}' },
  },
  nl: {
    confirm: { enabled: false, subject: 'Je bent ingeschreven: {title}', text: 'Hoi {name},\n\nJe plek voor {title} is vastgelegd.\n\nWanneer: {time}\n\n{link}\n\nDe knop weet wie je bent, dus je hoeft je niet opnieuw in te schrijven.\n\n{giveaway}' },
    remind: { enabled: false, minutes: 60, subject: 'Begint bijna: {title}', text: 'Hoi {name},\n\n{title} begint bijna.\n\nWanneer: {time}\n\n{link}' },
    follow: { enabled: false, hours: 24, subject: 'Over {title}', text: 'Hoi {name},\n\nBedankt voor je inschrijving voor {title}. Met deze knop ga je terug naar het webinar:\n\n{link}\n\n{giveaway}' },
  },
};
const WORDS: Record<Language, { locale: string; join: string; reason: string; stop: string }> = {
  en: { locale: 'en-GB', join: 'Go to the webinar', reason: 'You receive this email because you registered for {title}.', stop: 'No more emails about this webinar' },
  nl: { locale: 'nl-NL', join: 'Naar het webinar', reason: 'Je krijgt deze e-mail omdat je je hebt ingeschreven voor {title}.', stop: 'Geen e-mails meer over dit webinar' },
};

export function mergeMails(language: Language, input: MailInput = {}): Mails {
  const base = DEFAULTS[language];
  return { confirm: { ...base.confirm, ...input.confirm }, remind: { ...base.remind, ...input.remind }, follow: { ...base.follow, ...input.follow } };
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

/** Whoever registers types the name, and someone else may be the one who receives the email. So nothing in it may look like a link. */
export const cleanName = (name: string | null) => (name ?? '').replace(/[^\p{L}\p{M}\s'’.-]/gu, '').replace(/\.(?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

export interface MailContent {
  language: Language;
  subject: string;
  text: string;
  title: string;
  name: string | null;
  /** Start of the session. Null when people can watch right away. */
  start: number | null;
  timeZone: string;
  link: string;
  giveaway: { headline: string; buttonText: string; link: string } | null;
  /** Page where someone turns these emails off. */
  stop: string;
  buttonColor: string;
  logo: string | null;
}

export function renderMail(content: MailContent): { subject: string; html: string; text: string } {
  const { language, title, start, timeZone, link, giveaway, stop, buttonColor, logo } = content;
  const words = WORDS[language];
  const values: Record<string, string> = {
    name: cleanName(content.name), title, link, giveaway: giveaway?.link ?? '',
    time: start === null ? '' : `${new Intl.DateTimeFormat(words.locale, { dateStyle: 'full', timeStyle: 'short', timeZone }).format(start)}, ${timeZoneName(timeZone, start)}`,
  };
  // In one go, so a value can never add a placeholder of its own.
  const fill = (text: string) => text.replace(/( ?)\{(name|title|time|link|giveaway)\}/g, (_match, space: string, key: string) => (values[key] ? space + values[key] : ''));
  const buttons: Record<string, { title?: string; text: string; link: string } | null> = { '{link}': { text: words.join, link }, '{giveaway}': giveaway && { title: giveaway.headline, text: giveaway.buttonText, link: giveaway.link } };

  const parts = content.text.replace(/\r/g, '').split(/\n{2,}/).map((part) => part.trim())
    .filter((part) => part && !(part.includes('{time}') && start === null) && !(part.includes('{giveaway}') && !giveaway));
  const paragraph = 'margin:0 0 18px;font-size:16px;line-height:1.55;';
  const html = parts.map((part) => {
    const button = buttons[part];
    if (button) return `<p style="${paragraph}">${button.title ? `<strong style="display:block;margin:0 0 10px;">${escapeHtml(button.title)}</strong>` : ''}<a href="${escapeHtml(button.link)}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:${escapeHtml(buttonColor)};color:${readableOn(buttonColor)};font-weight:600;text-decoration:none;">${escapeHtml(button.text)}</a></p>`;
    return `<p style="${paragraph}">${escapeHtml(fill(part)).replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, (url) => `<a href="${url}" style="color:#000000;">${url}</a>`).replace(/\n/g, '<br>')}</p>`;
  }).join('\n');
  const plain = parts.map((part) => { const button = buttons[part]; return button ? `${button.title ? `${button.title}\n` : ''}${button.text}: ${button.link}` : fill(part); });
  const reason = words.reason.replace('{title}', () => title);
  const subject = fill(content.subject).replace(/\s+/g, ' ').trim() || title;
  return {
    subject,
    html: `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:32px 20px;background:#ffffff;color:#000000;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;">
<div style="max-width:560px;margin:0 auto;">
${logo ? `<img src="${escapeHtml(logo)}" alt="" style="display:block;max-width:160px;max-height:52px;margin:0 0 28px;">` : ''}
${html}
<p style="margin:32px 0 0;padding:16px 0 0;border-top:1px solid #d9d9d9;font-size:13px;line-height:1.5;color:#595959;">${escapeHtml(reason)} <a href="${escapeHtml(stop)}" style="color:#595959;">${escapeHtml(words.stop)}</a></p>
</div></body></html>`,
    text: `${plain.join('\n\n')}\n\n--\n${reason}\n${words.stop}: ${stop}\n`,
  };
}
