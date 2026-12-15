/** A one-page-or-more text PDF of the signed-in profile. ASCII only, so it downloads without a PDF library. */

const SKIP = new Set([
  'password', 'passwordhash', 'currentpassword', 'refreshtoken', 'accesstoken', 'otp', 'pin', '__v',
]);

const LABELS: Record<string, string> = {
  _id: 'Account ID',
  id: 'Account ID',
  name: 'Name',
  mobileNumber: 'Mobile number',
  phone: 'Phone',
  email: 'Email',
  role: 'Role',
  userType: 'User type',
  city: 'City',
  state: 'State',
  country: 'Country',
  isVerified: 'Phone verified',
  kycStatus: 'KYC status',
  referenceId: 'Reference ID',
  createdAt: 'Account created',
  updatedAt: 'Last updated',
  hasPassword: 'Password set',
  profilePhoto: 'Profile photo',
  latitude: 'Latitude',
  longitude: 'Longitude',
};

function label(key: string): string {
  if (LABELS[key]) return LABELS[key];
  const spaced = key.replace(/[_$]/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function formatWhen(d: Date): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const h = d.getHours();
  const hr = h % 12 || 12;
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${hr}:${min} ${h < 12 ? 'am' : 'pm'}`;
}

function formatScalar(value: string | number | boolean): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return formatWhen(d);
  }
  return value;
}

/** Latin letters stay readable. Other characters are kept as a short code so the PDF file stays plain text. */
function ascii(value: string): string {
  let out = '';
  for (const ch of value.normalize('NFC')) {
    const c = ch.codePointAt(0) ?? 63;
    if (c >= 32 && c <= 126) out += ch;
    else {
      const folded = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      if (folded && /^[\x20-\x7E]+$/.test(folded)) out += folded;
      else out += `U+${c.toString(16).toUpperCase()}`;
    }
  }
  return out;
}

function pdfEscape(value: string): string {
  return ascii(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrap(value: string, width = 88): string[] {
  const text = ascii(value);
  if (!text) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/)) {
    const parts = word.length > width ? word.match(new RegExp(`.{1,${width}}`, 'g')) ?? [word] : [word];
    for (const part of parts) {
      if (!cur) cur = part;
      else if (cur.length + 1 + part.length <= width) cur += ` ${part}`;
      else { lines.push(cur); cur = part; }
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function flatten(value: unknown, prefix = ''): string[] {
  if (value == null || value === '') return [];
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    const text = formatScalar(value);
    return prefix ? [`${prefix}: ${text}`] : [text];
  }
  if (Array.isArray(value)) {
    if (!value.length) return prefix ? [`${prefix}: None`] : [];
    if (value.every((item) => item == null || ['string', 'number', 'boolean'].includes(typeof item))) {
      return [`${prefix}: ${value.map((item) => (item == null ? '' : formatScalar(item as string | number | boolean))).filter(Boolean).join(', ')}`];
    }
    return value.flatMap((item, i) => flatten(item, `${prefix} ${i + 1}`.trim()));
  }
  if (typeof value === 'object') {
    const lines: string[] = [];
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (SKIP.has(key.toLowerCase())) continue;
      const name = prefix ? `${prefix} - ${label(key)}` : label(key);
      lines.push(...flatten(child, name));
    }
    return lines;
  }
  return [];
}

function streamFor(body: string[], pageIndex: number, pageCount: number): string {
  const title = pageIndex === 0 ? 'My data' : `My data (${pageIndex + 1} of ${pageCount})`;
  const cmds = [
    'BT',
    '/F1 18 Tf',
    '48 800 Td',
    `(${pdfEscape('Builtglory')}) Tj`,
    '/F1 13 Tf',
    '0 -24 Td',
    `(${pdfEscape(title)}) Tj`,
    '/F1 10 Tf',
    '0 -22 Td',
  ];
  body.forEach((line, i) => {
    if (i > 0) cmds.push('0 -14 Td');
    cmds.push(`(${pdfEscape(line)}) Tj`);
  });
  cmds.push('ET', '');
  return cmds.join('\n');
}

function renderPdf(pages: string[][]): string {
  const fontId = 3 + pages.length * 2;
  const pageIds: number[] = [];
  const contentIds: number[] = [];
  let next = 3;
  for (let i = 0; i < pages.length; i += 1) {
    pageIds.push(next);
    contentIds.push(next + 1);
    next += 2;
  }
  const objects: string[] = [];
  objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`;
  pages.forEach((lines, i) => {
    const pageId = pageIds[i];
    const contentId = contentIds[i];
    if (pageId == null || contentId == null) return;
    const stream = streamFor(lines, i, pages.length);
    objects[pageId] = `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>\nendobj\n`;
    objects[contentId] = `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`;
  });
  objects[fontId] = `${fontId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;

  let out = '%PDF-1.4\n';
  const offsets = new Array<number>(fontId + 1).fill(0);
  for (let id = 1; id <= fontId; id += 1) {
    offsets[id] = out.length;
    out += objects[id];
  }
  const xrefAt = out.length;
  let xref = `xref\n0 ${fontId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= fontId; id += 1) xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += xref;
  out += `trailer\n<< /Size ${fontId + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return out;
}

/** Personal data from GET /me, laid out as a PDF the customer can save. */
export function buildPersonalDataPdf(profile: unknown, exportedAt = new Date()): string {
  const body = [`Exported ${formatWhen(exportedAt)}`, '', ...flatten(profile)];
  const wrapped = body.flatMap((line) => wrap(line));
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += 46) pages.push(wrapped.slice(i, i + 46));
  return renderPdf(pages.length ? pages : [['No profile data']]);
}
