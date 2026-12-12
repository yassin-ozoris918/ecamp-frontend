/**
 * Lays the report's flow of blocks out on fixed A4 pages inside a hidden iframe (so the app's own
 * styles don't leak in), then turns the pages into a PDF with jsPDF, one image per page. The browser
 * draws the text, so Arabic names are shaped and ordered exactly as on screen.
 *
 * Why a PDF library here when the Student 360 dossier only prints: sharing to WhatsApp and the like
 * (Web Share API) needs a real PDF file, which the print dialog can't hand back. Print still uses the
 * same paginated HTML, like the dossier.
 */
import { PAGE_H, PAGE_W } from './reportHtml';

export interface Paginated {
  frame: HTMLIFrameElement;
  doc: Document;
  pages: HTMLElement[];
  /** Full HTML of the laid-out pages, for the print window. */
  printHtml: string;
  destroy: () => void;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function makeFrame(html: string): Promise<{ frame: HTMLIFrameElement; doc: Document }> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    // Off screen but laid out at full A4 width.
    frame.style.cssText = `position:fixed;left:-${PAGE_W * 3}px;top:0;width:${PAGE_W}px;height:${PAGE_H}px;border:0;visibility:hidden;pointer-events:none`;
    frame.onload = () => {
      const doc = frame.contentDocument;
      if (!doc) return reject(new Error('Report frame failed to load'));
      resolve({ frame, doc });
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

async function fontsReady(doc: Document) {
  try {
    // Fonts may be blocked or offline: don't wait forever, the system fonts are fine.
    await Promise.race([doc.fonts?.ready, new Promise((r) => setTimeout(r, 4000))]);
  } catch {
    /* ignore */
  }
}

/** Places every block of #flow on pages, splitting tables between rows with the header repeated. */
export async function paginate(html: string, onProgress?: (done: number, total: number) => void): Promise<Paginated> {
  const { frame, doc } = await makeFrame(html);
  await fontsReady(doc);
  const flow = doc.getElementById('flow')!;
  const pagesRoot = doc.getElementById('pages')!;
  const tpl = doc.getElementById('page-tpl') as HTMLTemplateElement;
  const blocks = Array.from(flow.children) as HTMLElement[];
  const pages: HTMLElement[] = [];
  let body!: HTMLElement;

  const newPage = () => {
    const page = (tpl.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
    pagesRoot.appendChild(page);
    pages.push(page);
    body = page.querySelector('.pb') as HTMLElement;
  };
  const fits = () => body.scrollHeight <= body.clientHeight + 1;
  /** Headings left at the bottom of a page go along with what follows them. */
  const carryKeepWithNext = (): HTMLElement[] => {
    const carry: HTMLElement[] = [];
    let last = body.lastElementChild as HTMLElement | null;
    while (last && last.classList.contains('kwn') && body.children.length > carry.length + 1) {
      carry.unshift(last);
      last = last.previousElementSibling as HTMLElement | null;
    }
    carry.forEach((c) => c.remove());
    return carry;
  };
  const breakPage = () => {
    const carry = carryKeepWithNext();
    newPage();
    carry.forEach((c) => body.appendChild(c));
  };
  const growIfStillTooTall = () => {
    // A single block taller than a page: let the page grow; the PDF scales that page down to fit.
    if (!fits()) body.closest('.page')!.classList.add('grow');
  };

  const placeTable = (table: HTMLTableElement) => {
    body.appendChild(table);
    if (fits()) return;
    table.remove();
    const head = table.tHead;
    const rows = Array.from(table.tBodies[0]?.rows ?? []);
    const shell = () => {
      const t = table.cloneNode(false) as HTMLTableElement;
      if (head) t.appendChild(head.cloneNode(true));
      t.appendChild(doc.createElement('tbody'));
      body.appendChild(t);
      return t;
    };
    let current = shell();
    for (const row of rows) {
      current.tBodies[0].appendChild(row);
      if (fits()) continue;
      row.remove();
      const empty = current.tBodies[0].rows.length === 0;
      if (empty) current.remove();
      if (body.children.length) breakPage();
      current = shell();
      current.tBodies[0].appendChild(row);
      growIfStillTooTall();
    }
  };

  newPage();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const kind = b.dataset.b;
    if (kind === 'break') {
      if (body.children.length) newPage();
      continue;
    }
    if (kind === 'table') placeTable(b as HTMLTableElement);
    else {
      body.appendChild(b);
      if (!fits() && body.children.length > 1) {
        b.remove();
        breakPage();
        body.appendChild(b);
      }
      growIfStillTooTall();
    }
    if (i % 25 === 0) {
      onProgress?.(i, blocks.length);
      await tick();
    }
  }
  flow.remove();
  if (!body.children.length && pages.length > 1) {
    body.closest('.page')!.remove();
    pages.pop();
  }

  // Page numbers, and the contents' page column.
  pages.forEach((p, i) => {
    const pn = p.querySelector('.pn');
    if (pn) pn.textContent = `Page ${i + 1} of ${pages.length}`;
  });
  doc.querySelectorAll<HTMLElement>('[data-toc]').forEach((cell) => {
    const anchor = doc.querySelector(`[data-anchor="${cell.dataset.toc}"]`);
    const page = anchor?.closest('.page');
    cell.textContent = page ? String(pages.indexOf(page as HTMLElement) + 1) : '—';
  });

  doc.body.classList.add('print');
  const printHtml = '<!DOCTYPE html>' + doc.documentElement.outerHTML.replace(/<template id="page-tpl">[\s\S]*?<\/template>/, '');
  doc.body.classList.remove('print');
  return { frame, doc, pages, printHtml, destroy: () => frame.remove() };
}

export interface PdfMeta {
  title: string;
  subject: string;
  author: string;
}

/** One JPEG per page into an A4 PDF. Pages render one at a time in a small frame to keep memory low. */
export async function renderPdf(p: Paginated, meta: PdfMeta, onProgress: (done: number, total: number) => void, isCancelled: () => boolean): Promise<Blob> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);
  // A frame holding only the current page: html2canvas copies the whole document for every call.
  const head = p.doc.head.outerHTML;
  const { frame, doc } = await makeFrame(`<!DOCTYPE html><html lang="en" dir="ltr">${head}<body></body></html>`);
  await fontsReady(doc);
  // 1.5x (144 dpi) keeps 9px table text sharp; with JPEG 0.8 a page is ~180 KB, small enough for WhatsApp.
  const scale = 1.5;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  try {
    for (let i = 0; i < p.pages.length; i++) {
      if (isCancelled()) throw new Error('cancelled');
      doc.body.innerHTML = p.pages[i].outerHTML;
      const el = doc.body.firstElementChild as HTMLElement;
      const canvas = await html2canvas(el, { scale, backgroundColor: '#ffffff', logging: false, useCORS: false, windowWidth: PAGE_W, width: PAGE_W, height: el.offsetHeight });
      const img = canvas.toDataURL('image/jpeg', 0.8);
      if (i > 0) pdf.addPage('a4', 'portrait');
      const ratio = canvas.height / canvas.width;
      if (ratio <= 297 / 210 + 0.001) pdf.addImage(img, 'JPEG', 0, 0, 210, 210 * ratio, undefined, 'FAST');
      else {
        const w = 297 / ratio;
        pdf.addImage(img, 'JPEG', (210 - w) / 2, 0, w, 297, undefined, 'FAST');
      }
      canvas.width = 0;
      canvas.height = 0;
      onProgress(i + 1, p.pages.length);
      await tick();
    }
  } finally {
    frame.remove();
  }
  pdf.setProperties({ title: meta.title, subject: meta.subject, author: meta.author, creator: 'E.Camp LMS', keywords: 'confidential, personal data' });
  return pdf.output('blob');
}
