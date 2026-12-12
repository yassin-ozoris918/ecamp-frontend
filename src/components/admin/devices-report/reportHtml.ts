/**
 * The Devices PDF report as HTML: a cover page with what was exported, by whom and when, counts and
 * contents, then one section per student. Same look as the Student 360 evidence dossier (navy section
 * bars, light grey tables), laid out for A4 portrait.
 *
 * The flow is a list of top-level blocks that the paginator (paginate.ts) places on pages:
 *   data-b="unit"   kept whole on one page
 *   data-b="table"  split between rows; the header row repeats on the next page
 *   data-b="break"  starts a new page
 * class "kwn" keeps a block (a heading) on the same page as the block after it.
 *
 * Everything that comes from the database goes through esc(). Names and other free text sit in <bdi>,
 * so Arabic reads right-to-left inside the English report.
 */
import type { TFunction } from 'i18next';
import { formatAcademicProfile, formatDateTime } from '../../student360/format';
import { viewerCode } from '../../../lib/watermark';
import type { ReportAttempt, ReportData, ReportDevice, ReportRequest, ReportSelection, ReportSignals, ReportStudent } from './types';

export const PAGE_W = 794; // A4 at 96 dpi
export const PAGE_H = 1123;

const SECTION_TITLES: Record<ReportSelection['section'], string> = {
  requests: 'Device change requests',
  suspicious: 'Possible account sharing',
  activity: 'Sign-in activity',
  watermark: 'Watermark leak lookup',
};

export function sectionTitle(s: ReportSelection['section']) {
  return SECTION_TITLES[s];
}

export function esc(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
/** Free text (names, notes, video titles) in its own direction. */
const txt = (v: unknown, empty = '—') => (v === null || v === undefined || v === '' ? `<span class="m">${empty}</span>` : `<bdi>${esc(v)}</bdi>`);
/** Codes, addresses and user agents: always left-to-right. */
const ltr = (v: unknown, empty = '—') => (v === null || v === undefined || v === '' ? `<span class="m">${empty}</span>` : `<span dir="ltr" class="ltr">${esc(v)}</span>`);
const dt = (v?: string | null) => (v ? `<span class="nw">${esc(formatDateTime(v))}</span>` : '<span class="m">—</span>');
const pct = (n?: number | null) => (typeof n === 'number' ? `${Math.round(n * 100)}%` : '—');

const unit = (html: string, cls = '') => `<div data-b="unit" class="${cls}">${html}</div>`;
const heading = (n: string, title: string, sub = '') =>
  `<div data-b="unit" class="kwn h2"><span class="h2n">${n}</span>${esc(title)}${sub ? `<span class="h2s">${sub}</span>` : ''}</div>`;
const sub = (title: string, right = '') => `<div data-b="unit" class="kwn h3"><span>${title}</span>${right ? `<span class="h3r">${right}</span>` : ''}</div>`;
const empty = (msg: string) => unit(`<p class="empty">${esc(msg)}</p>`);
function table(head: string[], rows: string[][], opts: { widths?: (string | null)[]; cls?: string; rowCls?: (i: number) => string } = {}) {
  const ths = head.map((h, i) => `<th${opts.widths?.[i] ? ` style="width:${opts.widths[i]}"` : ''}>${h}</th>`).join('');
  const trs = rows.map((r, i) => `<tr class="${opts.rowCls?.(i) ?? ''}">${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
  return `<table data-b="table" class="t ${opts.cls ?? ''}"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}
/** Two-column label/value grid. */
function facts(items: [string, string][], cols = 3) {
  return `<div class="facts c${cols}">${items.map(([k, v]) => `<div class="f"><span class="fk">${esc(k)}</span><span class="fv">${v}</span></div>`).join('')}</div>`;
}
const chip = (label: string, tone: 'red' | 'amber' | 'green' | 'blue' | 'grey' | 'navy' = 'grey') => `<span class="chip ${tone}">${esc(label)}</span>`;

export interface ReportText {
  t: TFunction;
}

function makeWords(t: TFunction) {
  const device = (kind?: string | null, label?: string | null) => {
    if (!label && (!kind || kind === 'unknown')) return 'Unknown device';
    const base = t(`deviceBlock.kind.${kind || 'unknown'}`, { defaultValue: label || 'device' }) as string;
    const detail = label?.includes('·') ? label.split('·').slice(1).join('·').trim() : '';
    const name = base === 'device' ? label || 'Unknown device' : base;
    return detail ? `${name} (${detail})` : name;
  };
  const outcome = (o: string) => t(`devicesAdmin.outcome.${o}`, { defaultValue: o }) as string;
  const attemptReason = (reason?: string | null) => {
    if (!reason) return '';
    const key = reason.replace(/_bad_proof$/, '');
    const base = t(`devicesAdmin.reason.${key}`, { defaultValue: key.replace(/_/g, ' ') }) as string;
    return reason.endsWith('_bad_proof') && reason !== 'bad_proof' ? `${base} · ${t('devicesAdmin.reason.bad_proof')}` : base;
  };
  const riskReason = (r: { code: string; count?: number }) => t(`devicesAdmin.riskReason.${r.code}`, { count: r.count ?? 1, defaultValue: r.code.replace(/_/g, ' ') }) as string;
  return { device, outcome, attemptReason, riskReason };
}

const RISK_TONE = { high: 'red', medium: 'amber', low: 'green' } as const;
const riskChip = (r: ReportStudent['risk']) => chip(`${r.level === 'high' ? 'High' : r.level === 'medium' ? 'Medium' : 'Low'} risk · ${r.score}`, RISK_TONE[r.level]);
const outcomeTone = (o: string) => (o === 'BLOCKED' || o === 'NEEDS_APPROVAL' ? 'red' : o === 'NEW_BROWSER' ? 'blue' : o === 'BOUND' ? 'navy' : o === 'LEGACY' ? 'grey' : 'green');
const statusChip = (s: string) => chip(s === 'PENDING' ? 'Waiting' : s === 'APPROVED' ? 'Approved' : s === 'REJECTED' ? 'Rejected' : s, s === 'PENDING' ? 'amber' : s === 'APPROVED' ? 'green' : 'red');
const accountStatus = (s: ReportStudent) => (s.deletedAt ? chip('Deleted', 'red') : s.isActive ? chip('Active', 'green') : chip('Deactivated', 'amber'));
const deviceStatus = (d: ReportDevice) => (d.status === 'ACTIVE' ? chip('Active', 'green') : chip(d.status === 'REPLACED' ? 'Replaced' : d.status === 'RESET' ? 'Reset' : d.status, 'grey'));
const END_REASON: Record<string, string> = { change_approved: 'Replaced after an approved change request', admin_reset: 'Reset by an admin' };
const MISMATCH: Record<string, string> = { os: 'Different operating system', model: 'Different phone model', form_factor: 'Phone vs. tablet' };
const TAMPER: Record<string, string> = { removed: 'Watermark removed', hidden: 'Watermark hidden', altered: 'Watermark altered' };

function signalRows(s: ReportSignals | null): [string, string][] {
  if (!s) return [['Hardware details', '<span class="m">Not reported (linked with the old device check)</span>']];
  return [
    ['Operating system', ltr(s.os)],
    ['Platform', ltr(s.platform)],
    ['Phone / tablet model', ltr(s.model)],
    ['Form factor', s.mobile === null ? '—' : s.mobile ? 'Mobile' : 'Desktop / tablet'],
    ['Graphics (GPU)', ltr(s.gpu)],
    ['GPU vendor', ltr(s.gpuVendor)],
    ['Screen', ltr(s.screen)],
    ['Colour depth', s.colorDepth ? `${s.colorDepth}-bit` : '—'],
    ['CPU threads', s.cores ? String(s.cores) : '—'],
    ['Memory', s.memory ? `${s.memory} GB` : '<span class="m">hidden by browser</span>'],
    ['Touch points', s.touch === null ? '—' : String(s.touch)],
    ['Time zone', ltr(s.tz)],
  ];
}

/** Side-by-side hardware of the requested device and the one in use, with matching rows marked. */
function comparison(req: ReportRequest, w: ReturnType<typeof makeWords>) {
  const a = signalRows(req.requestedSignals);
  const b = signalRows(req.currentDevice?.signals ?? null);
  const keys = [...new Set([...a.map((x) => x[0]), ...b.map((x) => x[0])])];
  const get = (rows: [string, string][], k: string) => rows.find((r) => r[0] === k)?.[1] ?? '—';
  const rows = keys.map((k) => {
    const va = get(a, k);
    const vb = get(b, k);
    const same = va === vb && !va.includes('class="m"');
    return [esc(k), va, vb, same ? '<span class="ok">same</span>' : '<span class="m">differs</span>'];
  });
  return table(
    ['Detail', `Requested: ${esc(w.device(req.kind, req.label))}`, req.currentDevice ? `In use then: ${esc(w.device(req.currentDevice.kind, req.currentDevice.label))}` : 'In use then: none', ''],
    rows,
    { widths: ['22%', '33%', '33%', '12%'], cls: 'cmp' },
  );
}

function requestBlock(req: ReportRequest, w: ReturnType<typeof makeWords>, selected: boolean) {
  const sim = req.similarity
    ? req.similarity.hardMismatch
      ? `<strong>${pct(req.similarity.score)}</strong> · ${esc(MISMATCH[req.similarity.hardMismatch] ?? req.similarity.hardMismatch)}`
      : `<strong>${pct(req.similarity.score)}</strong> hardware match`
    : '<span class="m">Can’t compare (no hardware details)</span>';
  const decided =
    req.status === 'PENDING'
      ? '<span class="m">Not decided yet</span>'
      : `${req.status === 'APPROVED' ? 'Approved' : 'Rejected'} by ${txt(req.reviewedBy?.fullName ?? 'an admin')}${req.reviewedBy?.email ? ` · ${ltr(req.reviewedBy.email)}` : ''}`;
  const head = `<div class="card-h">${selected ? chip('Selected', 'navy') : ''}${statusChip(req.status)}<strong>${esc(w.device(req.kind, req.label))}</strong><span class="m">asked ${esc(formatDateTime(req.createdAt))}</span></div>`;
  const info = facts(
    [
      ['Requested device', esc(w.device(req.kind, req.label))],
      ['Device in use then', req.currentDevice ? `${esc(w.device(req.currentDevice.kind, req.currentDevice.label))} · ${deviceStatus(req.currentDevice as ReportDevice)}` : '<span class="m">No device linked</span>'],
      ['Similarity', sim],
      ['Browser', txt(req.browserName)],
      ['IP address', ltr(req.ipAddress)],
      ['Browser key', req.hasKey ? 'Yes (signed device key)' : '<span class="m">No key (old browser)</span>'],
      ['Requested at', dt(req.createdAt)],
      ['Last updated', dt(req.updatedAt)],
      ['Status', statusChip(req.status)],
      ['Decision', decided],
      ['Decided at', dt(req.reviewedAt)],
      ['Admin note', txt(req.reviewNote)],
      ['Student’s note', txt(req.note ? `“${req.note}”` : '')],
    ],
    3,
  );
  const ua = `<div class="ua"><span class="fk">User agent</span> ${ltr(req.userAgent)}</div>`;
  return [unit(`<div class="card${selected ? ' sel' : ''}">${head}${info}${ua}</div>`, 'kwn'), comparison(req, w)];
}

function attemptRows(rows: ReportAttempt[], w: ReturnType<typeof makeWords>) {
  return rows.map((a) => [
    dt(a.createdAt),
    chip(w.outcome(a.outcome), outcomeTone(a.outcome) as any),
    `${esc(w.attemptReason(a.reason))}${typeof a.matchScore === 'number' && a.matchScore > 0 && a.outcome !== 'BOUND' ? `<div class="m">${pct(a.matchScore)} hardware match</div>` : ''}`,
    `${esc(w.device(a.kind, a.label))}<div class="m">${txt(a.browserName, '')}</div>`,
    ltr(a.ipAddress),
    `<span class="uat">${ltr(a.userAgent)}</span>`,
  ]);
}
const ATTEMPT_HEAD = ['Time', 'Result', 'Reason', 'Device · browser', 'IP address', 'User agent'];
const ATTEMPT_W = ['14%', '11%', '19%', '17%', '11%', '28%'];

function studentSection(s: ReportStudent, idx: number, total: number, sel: ReportSelection, w: ReturnType<typeof makeWords>, limits: ReportData['limits']) {
  const out: string[] = [];
  const active = s.devices.find((d) => d.status === 'ACTIVE');
  out.push('<div data-b="break"></div>');
  out.push(
    unit(
      `<div class="sh" data-anchor="s-${idx}">
        <div class="shi">${idx + 1}<span>/${total}</span></div>
        <div class="shm">
          <div class="shn"><bdi>${esc(s.fullName)}</bdi></div>
          <div class="shc">${ltr([s.email, s.phoneNumber].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="shb">${accountStatus(s)}${riskChip(s.risk)}</div>
      </div>`,
      'kwn',
    ),
  );

  // Why this student is in the report
  const pickedRequests = s.requests.filter((r) => sel.requestIds.includes(r.id));
  const pickedAttempts = sel.attempts.filter((a) => a.student?.id === s.id);
  if (sel.section === 'requests' && pickedRequests.length) {
    out.push(sub(`Selected change request${pickedRequests.length > 1 ? 's' : ''}`));
    for (const r of pickedRequests) out.push(...requestBlock(r, w, true));
  } else if (sel.section === 'activity' && pickedAttempts.length) {
    out.push(sub(`Selected sign-in attempt${pickedAttempts.length > 1 ? 's' : ''}`, `${pickedAttempts.length}`));
    out.push(table(ATTEMPT_HEAD, attemptRows(pickedAttempts, w), { widths: ATTEMPT_W, cls: 'sel' }));
  } else if (sel.section === 'watermark' && sel.filter) {
    out.push(unit(`<div class="callout">Found by ${esc(sel.filter)}. The code on a video is the first 8 characters of this account’s id.</div>`));
  }

  // 1. Student
  out.push(heading('1', 'Student'));
  out.push(
    unit(
      facts([
        ['Full name', txt(s.fullName)],
        ['Email', ltr(s.email)],
        ['Phone', ltr(s.phoneNumber)],
        ['Parent phone', ltr(s.parentPhoneNumber)],
        ['Account status', accountStatus(s)],
        ['Account id', ltr(s.id)],
        ['Registered', dt(s.createdAt)],
        ['Last sign-in', dt(s.lastLoginAt)],
        ['Deleted', s.deletedAt ? dt(s.deletedAt) : '<span class="m">No</span>'],
        ['Bound device', active ? `${esc(w.device(active.kind, active.label))} <span class="m">since ${esc(formatDateTime(active.createdAt))}</span>` : s.deviceId ? `<span class="m">Old device check only:</span> ${ltr(s.deviceId)}` : '<span class="m">No device linked</span>'],
        ['Watermark code', ltr(viewerCode(s.id))],
        ['Academic profile', txt(formatAcademicProfile(s))],
      ]),
    ),
  );

  // 2. Risk
  out.push(heading('2', 'Sharing risk', 'last 30 days; device changes over 90 days'));
  const bar = `<div class="risk"><div class="rs"><span class="rsn ${RISK_TONE[s.risk.level]}">${s.risk.score}</span><span class="m">/ 100</span></div><div class="rb"><div class="rbf ${RISK_TONE[s.risk.level]}" style="width:${Math.max(2, s.risk.score)}%"></div></div>${riskChip(s.risk)}</div>`;
  out.push(unit(`${bar}<p class="note">A high score isn’t proof of sharing. Each sign below adds points (50+ is high, 20+ medium). Check the student’s activity before acting.</p>`, 'kwn'));
  out.push(
    s.risk.reasons.length
      ? table(
          ['#', 'Sign', 'Code', 'Count'],
          s.risk.reasons.map((r, i) => [String(i + 1), esc(w.riskReason(r)), ltr(r.code), r.count === undefined || r.count === null ? '—' : String(r.count)]),
          { widths: ['5%', '60%', '25%', '10%'] },
        )
      : empty('No signs of account sharing.'),
  );

  // 3. Devices and browsers
  out.push(heading('3', 'Devices and browsers', `${s.devices.length} device${s.devices.length === 1 ? '' : 's'} on record`));
  if (!s.devices.length) out.push(empty(s.deviceId ? 'Linked with the old device check only; no hardware details yet.' : 'No device linked yet.'));
  for (const d of s.devices) {
    out.push(
      unit(
        `<div class="card">
          <div class="card-h">${deviceStatus(d)}<strong>${esc(w.device(d.kind, d.label))}</strong><span class="m">${esc(d.category)}</span></div>
          ${facts([
            ['Linked', dt(d.createdAt)],
            ['Last seen', dt(d.lastSeenAt)],
            ['Ended', d.endedAt ? `${dt(d.endedAt)}${d.endReason ? ` <span class="m">· ${esc(END_REASON[d.endReason] ?? d.endReason)}</span>` : ''}` : '<span class="m">In use</span>'],
            ...signalRows(d.signals),
          ])}
        </div>`,
        'kwn',
      ),
    );
    out.push(
      d.browsers.length
        ? table(
            ['Browser', 'Added', 'Last seen', 'Last IP', 'Removed', 'User agent'],
            d.browsers.map((b) => [txt(b.name), dt(b.createdAt), dt(b.lastSeenAt), ltr(b.lastIp), b.revokedAt ? dt(b.revokedAt) : '<span class="ok">Active</span>', `<span class="uat">${ltr(b.userAgent)}</span>`]),
            { widths: ['11%', '14%', '14%', '11%', '14%', '36%'] },
          )
        : empty('No browsers on this device.'),
    );
  }

  // 4. Change requests
  out.push(heading('4', 'Device change requests', `${s.requests.length}`));
  const otherRequests = sel.section === 'requests' ? s.requests.filter((r) => !sel.requestIds.includes(r.id)) : s.requests;
  if (!s.requests.length) out.push(empty('No device change requests.'));
  else if (!otherRequests.length) out.push(empty('Only the selected request above.'));
  for (const r of otherRequests) out.push(...requestBlock(r, w, false));

  // 5. Sign-in attempts
  const counts = Object.entries(s.attemptCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([o, n]) => chip(`${w.outcome(o)}: ${n}`, outcomeTone(o) as any))
    .join(' ');
  out.push(heading('5', 'Sign-in attempts', s.attemptsTotal > s.attempts.length ? `latest ${s.attempts.length} of ${s.attemptsTotal}` : `${s.attemptsTotal}`));
  if (s.attempts.length) {
    out.push(unit(`<div class="counts">${counts}</div>`, 'kwn'));
    out.push(table(ATTEMPT_HEAD, attemptRows(s.attempts, w), { widths: ATTEMPT_W, rowCls: (i) => (pickedAttempts.some((p) => p.id === s.attempts[i].id) ? 'hl' : '') }));
  } else out.push(empty('No sign-in attempts recorded.'));

  // 6. Device history
  out.push(heading('6', 'Device change history', s.history.length >= limits.history ? `latest ${limits.history}` : `${s.history.length}`));
  out.push(
    s.history.length
      ? table(
          ['Time', 'Action', 'Device reference', 'IP address', 'Browser / user agent'],
          s.history.map((h) => [dt(h.createdAt), chip(h.action, h.action === 'REGISTERED' ? 'green' : h.action === 'REPLACED' ? 'blue' : 'amber'), `<span class="uat">${ltr(h.deviceFingerprint)}</span>`, ltr(h.ipAddress), `<span class="uat">${ltr(h.browser)}</span>`]),
          { widths: ['15%', '12%', '25%', '12%', '36%'] },
        )
      : empty('No device changes recorded.'),
  );

  // 7. Watermark
  const tamperTotal = s.tampers.reduce((n, t) => n + t.count, 0);
  out.push(heading('7', 'Watermark tampering', s.tampers.length ? `${tamperTotal} time${tamperTotal === 1 ? '' : 's'} in ${s.tampers.length} video${s.tampers.length === 1 ? '' : 's'}` : ''));
  out.push(
    s.tampers.length
      ? table(
          ['Video', 'Times', 'What happened (last)', 'Last time', 'Playback started'],
          s.tampers.map((t) => [txt(t.video), String(t.count), esc(TAMPER[t.kind ?? ''] ?? t.kind ?? '—'), dt(t.at), dt(t.startedAt)]),
          { widths: ['36%', '8%', '20%', '18%', '18%'] },
        )
      : empty('No watermark tampering reported.'),
  );
  out.push(unit(`<div class="end">End of section ${idx + 1} · <bdi>${esc(s.fullName)}</bdi></div>`));
  return out.join('');
}

function cover(data: ReportData, sel: ReportSelection, w: ReturnType<typeof makeWords>) {
  const st = data.students;
  const n = (f: (s: ReportStudent) => number) => st.reduce((a, s) => a + f(s), 0);
  const high = st.filter((s) => s.risk.level === 'high').length;
  const medium = st.filter((s) => s.risk.level === 'medium').length;
  const pending = n((s) => s.requests.filter((r) => r.status === 'PENDING').length);
  const blocked = n((s) => (s.attemptCounts.BLOCKED ?? 0) + (s.attemptCounts.NEEDS_APPROVAL ?? 0));
  const tampers = n((s) => s.tampers.reduce((a, t) => a + t.count, 0));
  const itemWord = sel.section === 'requests' ? 'change request' : sel.section === 'activity' ? 'sign-in attempt' : 'student';
  const kpis: [string, number, string][] = [
    ['Students', st.length, ''],
    ['High risk', high, high ? 'red' : ''],
    ['Medium risk', medium, medium ? 'amber' : ''],
    ['Change requests', n((s) => s.requests.length), ''],
    ['Waiting requests', pending, pending ? 'amber' : ''],
    ['Sign-in attempts', n((s) => s.attemptsTotal), ''],
    ['Blocked attempts', blocked, blocked ? 'red' : ''],
    ['Watermark tampering', tampers, tampers ? 'red' : ''],
  ];
  const highlight = (s: ReportStudent) => {
    if (sel.section === 'requests') {
      const r = s.requests.find((x) => sel.requestIds.includes(x.id));
      return r ? `${statusChip(r.status)} ${esc(w.device(r.kind, r.label))}${r.similarity ? ` · ${pct(r.similarity.score)} match` : ''}` : '';
    }
    if (sel.section === 'activity') {
      const picked = sel.attempts.filter((a) => a.student?.id === s.id);
      const blockedN = picked.filter((a) => a.outcome === 'BLOCKED' || a.outcome === 'NEEDS_APPROVAL').length;
      return `${picked.length} sign-in${picked.length === 1 ? '' : 's'} selected${blockedN ? ` · ${blockedN} blocked` : ''}`;
    }
    const top = s.risk.reasons[0];
    return top ? esc(w.riskReason(top)) + (s.risk.reasons.length > 1 ? ` <span class="m">+${s.risk.reasons.length - 1} more</span>` : '') : '<span class="m">No signs</span>';
  };
  const by = data.generatedBy;
  return [
    unit(
      `<div class="cover">
        <div class="brand">E.Camp <span>LMS</span></div>
        <div class="ct">Device Security Report</div>
        <div class="cs">${esc(sectionTitle(sel.section))}</div>
        <div class="cm">
          ${facts(
            [
              ['Exported from', `Admin › Devices › ${esc(sectionTitle(sel.section))}`],
              ['Filter', sel.filter ? txt(sel.filter) : '<span class="m">None</span>'],
              ['Items selected', `${sel.itemCount} ${itemWord}${sel.itemCount === 1 ? '' : 's'}`],
              ['Exported by', by ? `${txt(by.fullName)}<div>${ltr(by.email)}</div>` : '—'],
              ['Generated', dt(data.generatedAt)],
              ['Students in report', String(st.length)],
            ],
            3,
          )}
        </div>
      </div>`,
    ),
    unit(`<div class="kpis">${kpis.map(([k, v, tone]) => `<div class="kpi ${tone}"><span class="kv">${v}</span><span class="kk">${esc(k)}</span></div>`).join('')}</div>`),
    unit(
      `<div class="notice"><strong>Confidential.</strong> This report holds students’ personal data (names, emails, phone numbers, IP addresses). Share it only with people who need it, and delete copies you no longer need.</div>
       <div class="notice amber"><strong>A high risk score isn’t proof.</strong> It counts signs of account sharing; a student can trigger some of them innocently (a new phone, a shared family computer, the same laptop model as a classmate). Check the activity before acting.</div>`,
    ),
    sub('Contents', `${st.length} section${st.length === 1 ? '' : 's'}`),
    table(
      ['#', 'Student', 'Contact', 'Risk', 'Why selected', 'Page'],
      st.map((s, i) => [String(i + 1), `<strong>${txt(s.fullName)}</strong>`, `${ltr(s.email)}<div>${ltr(s.phoneNumber, '')}</div>`, riskChip(s.risk), highlight(s), `<span data-toc="s-${i}">…</span>`]),
      { widths: ['5%', '22%', '25%', '14%', '27%', '7%'], cls: 'toc' },
    ),
  ].join('');
}

const CSS = `
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff}
body{font-family:'Outfit','Cairo','Segoe UI',Tahoma,Arial,sans-serif;color:#0f172a;font-size:10.5px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
bdi{unicode-bidi:isolate}
.ltr{unicode-bidi:isolate;direction:ltr}
#flow{width:${PAGE_W}px;padding:0 40px}
.page{width:${PAGE_W}px;height:${PAGE_H}px;position:relative;background:#fff;overflow:hidden;display:flex;flex-direction:column}
.page.grow{height:auto;min-height:${PAGE_H}px;overflow:visible}
.ph{height:46px;margin:0 40px;display:flex;align-items:flex-end;justify-content:space-between;padding-bottom:7px;border-bottom:2px solid #0f172a;font-size:9px;color:#475569;flex:none}
.ph b{color:#0f172a;font-size:10px;letter-spacing:.3px}
.ph .conf{color:#9f1239;font-weight:700;letter-spacing:.6px;text-transform:uppercase;font-size:8.5px}
.pb{flex:1;margin:0 40px;padding-top:14px;display:flow-root;overflow:hidden}
.page.grow .pb{overflow:visible}
.pf{height:34px;margin:0 40px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid #cbd5e1;font-size:8.5px;color:#64748b;flex:none}
.m{color:#64748b}
.nw{white-space:nowrap}
.ok{color:#047857;font-weight:600}
.empty{margin:0 0 10px;padding:8px 10px;border:1px dashed #cbd5e1;border-radius:6px;color:#64748b;font-style:italic;text-align:center}
.note{margin:6px 0 8px;font-size:9.5px;color:#475569}
.h2{display:flex;align-items:center;gap:8px;background:#0f172a;color:#fff;padding:6px 10px;border-radius:5px;font-weight:700;font-size:11.5px;letter-spacing:.3px;margin:14px 0 8px;text-transform:uppercase}
.h2n{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#06b6d4;color:#0f172a;font-size:10px}
.h2s{margin-left:auto;font-weight:500;font-size:9.5px;text-transform:none;letter-spacing:0;color:#cbd5e1}
.h3{display:flex;align-items:baseline;justify-content:space-between;border-bottom:1.5px solid #0f172a;padding-bottom:3px;margin:14px 0 8px;font-size:12px;font-weight:700}
.h3r{font-size:9.5px;color:#64748b;font-weight:500}
.t{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9px;margin:0 0 10px}
.t th,.t td{border:1px solid #cbd5e1;padding:4px 5px;text-align:left;vertical-align:top;word-break:break-word;overflow-wrap:anywhere}
.t th{background:#f1f5f9;font-weight:700;color:#0f172a;font-size:8.5px;text-transform:uppercase;letter-spacing:.2px}
.t tbody tr:nth-child(even) td{background:#f8fafc}
.t tr.hl td{background:#ecfeff !important;border-color:#67e8f9}
.t.sel td{background:#ecfeff !important}
.t.cmp td:first-child{color:#475569;font-weight:600}
.uat{font-size:8px;color:#334155}
.facts{display:grid;gap:6px 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:9px 10px;margin:0 0 10px}
.facts.c3{grid-template-columns:repeat(3,1fr)}
.facts.c2{grid-template-columns:repeat(2,1fr)}
.f{min-width:0}
.fk{display:block;font-size:8.5px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:.2px}
.fv{display:block;font-weight:600;word-break:break-word;overflow-wrap:anywhere}
.chip{display:inline-block;padding:1px 6px;border-radius:9px;font-size:8.5px;font-weight:700;background:#e2e8f0;color:#1e293b;white-space:nowrap;margin-right:3px}
.chip.red{background:#ffe4e6;color:#9f1239}.chip.amber{background:#fef3c7;color:#92400e}.chip.green{background:#d1fae5;color:#065f46}
.chip.blue{background:#cffafe;color:#155e75}.chip.navy{background:#0f172a;color:#fff}.chip.grey{background:#e2e8f0;color:#334155}
.card{border:1px solid #94a3b8;border-radius:7px;padding:9px 10px 2px;margin:0 0 8px}
.card.sel{border:2px solid #06b6d4;background:#f0fdff}
.card-h{display:flex;align-items:center;gap:6px;margin-bottom:7px;font-size:11px;flex-wrap:wrap}
.card-h .m{margin-left:auto;font-size:9px}
.card .facts{background:#fff}
.ua{font-size:8.5px;margin:-4px 0 8px;word-break:break-all}
.ua .fk{display:inline}
.sh{display:flex;align-items:center;gap:12px;background:linear-gradient(90deg,#0f172a,#1e293b);color:#fff;border-radius:8px;padding:12px 14px;margin:0 0 6px}
.shi{font-size:22px;font-weight:800;color:#22d3ee;line-height:1}
.shi span{font-size:11px;color:#94a3b8;font-weight:600}
.shm{flex:1;min-width:0}
.shn{font-size:17px;font-weight:800;line-height:1.25}
.shc{font-size:10px;color:#cbd5e1}
.shb{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}
.callout{border-left:3px solid #06b6d4;background:#ecfeff;padding:7px 10px;border-radius:0 6px 6px 0;margin:6px 0 4px}
.risk{display:flex;align-items:center;gap:12px;border:1px solid #cbd5e1;border-radius:7px;padding:8px 10px}
.rs{display:flex;align-items:baseline;gap:3px}
.rsn{font-size:24px;font-weight:800}
.rsn.red{color:#be123c}.rsn.amber{color:#b45309}.rsn.green{color:#047857}
.rb{flex:1;height:8px;border-radius:4px;background:#e2e8f0;overflow:hidden}
.rbf{height:100%}.rbf.red{background:#e11d48}.rbf.amber{background:#f59e0b}.rbf.green{background:#10b981}
.counts{margin:0 0 6px}
.end{text-align:center;color:#94a3b8;font-size:8.5px;margin:12px 0 4px;letter-spacing:.4px}
.cover{background:linear-gradient(135deg,#0f172a 0%,#13324a 100%);color:#fff;border-radius:10px;padding:26px 26px 18px;margin:0 0 14px}
.brand{font-size:13px;font-weight:800;letter-spacing:1px;color:#22d3ee;text-transform:uppercase}
.brand span{color:#94a3b8;font-weight:600}
.ct{font-size:30px;font-weight:800;margin-top:14px;line-height:1.1}
.cs{font-size:16px;color:#a5f3fc;margin:4px 0 16px;font-weight:600}
.cover .facts{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.18);margin:0}
.cover .fk{color:#94a3b8}.cover .fv{color:#fff}.cover .m{color:#94a3b8}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 12px}
.kpi{border:1px solid #cbd5e1;border-radius:7px;padding:8px 10px;background:#f8fafc}
.kpi.red{border-color:#fda4af;background:#fff1f2}.kpi.amber{border-color:#fcd34d;background:#fffbeb}
.kv{display:block;font-size:20px;font-weight:800;line-height:1.1}
.kk{font-size:8.5px;color:#475569;text-transform:uppercase;font-weight:600;letter-spacing:.2px}
.notice{border:1px solid #fecdd3;background:#fff1f2;border-radius:7px;padding:8px 10px;margin:0 0 8px;font-size:9.5px;color:#4c0519}
.notice.amber{border-color:#fde68a;background:#fffbeb;color:#451a03}
.toc td:last-child{text-align:center;font-weight:700}
@media screen{body.print{background:#e2e8f0}body.print .page{margin:16px auto;box-shadow:0 2px 12px rgba(15,23,42,.18)}}
@media print{@page{size:A4 portrait;margin:0}body.print .page{page-break-after:always;break-after:page;margin:0;box-shadow:none}body.print .page:last-child{page-break-after:auto;break-after:auto}}
`;

/** The document the paginator works on: styles, the flow of blocks, and an empty #pages. */
export function buildReportDocument(data: ReportData, sel: ReportSelection, t: TFunction, fontHref?: string | null) {
  const w = makeWords(t);
  const sections = data.students.map((s, i) => studentSection(s, i, data.students.length, sel, w, data.limits)).join('');
  const title = `Device Security Report – ${sectionTitle(sel.section)}`;
  const by = data.generatedBy?.fullName ?? '';
  const pageHeader = `<div class="ph"><span><b>E.CAMP · DEVICE SECURITY REPORT</b> · ${esc(sectionTitle(sel.section))}</span><span class="conf">Confidential · personal data</span></div>`;
  const pageFooter = `<div class="pf"><span>Generated ${esc(formatDateTime(data.generatedAt))}${by ? ` by <bdi>${esc(by)}</bdi>` : ''}</span><span class="pn"></span></div>`;
  const html = `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="UTF-8"/><title>${esc(title)}</title>${
    fontHref ? `<link rel="stylesheet" href="${esc(fontHref)}"/>` : ''
  }<style>${CSS}</style></head><body><template id="page-tpl"><div class="page">${pageHeader}<div class="pb"></div>${pageFooter}</div></template><div id="flow">${cover(data, sel, w)}${sections}</div><div id="pages"></div></body></html>`;
  return { html, title };
}
