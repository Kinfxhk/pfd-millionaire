const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Span { start: number; end: number }

/** Finds whole-term matches, so "ES" skips "moves", "4%" skips "24%", and "$1" skips "$1M". */
function findSpans(text: string, keywords: string[]): Span[] {
  const spans: Span[] = [];
  const list = [...new Set(keywords.map((k) => k?.trim() ?? '').filter((k) => k.length >= 2))];
  list.sort((a, b) => b.length - a.length);
  for (const kw of list) {
    const body = escapeRegex(kw).replace(/([A-Za-z])[ -]+(?=[A-Za-z])/g, '$1[ -]+');
    const re = new RegExp(body, 'gi');
    const acronym = /^[A-Z]{2,3}$/.test(kw);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const start = m.index;
      let end = start + m[0].length;
      const before = text.slice(Math.max(0, start - 2), start);
      const after = text.slice(end, end + 6);
      let ok = true;
      if (acronym && m[0] !== kw) ok = false;
      if (/^[A-Za-z0-9]/.test(kw) && /[A-Za-z0-9]$/.test(before)) ok = false;
      if (/^[0-9]/.test(kw) && /[0-9][.,]$/.test(before)) ok = false;
      if (/[0-9]$/.test(kw) && /^(?:[0-9]|[.,][0-9]|[A-Za-z])/.test(after)) ok = false;
      if (acronym && /^[A-Za-z]/.test(after)) {
        const plural = /^e?s(?![A-Za-z])/.exec(after);
        if (plural) end += plural[0].length;
        else ok = false;
      } else if (!acronym && /[A-Za-z]$/.test(kw) && /^[A-Za-z]/.test(after)) {
        const inflection = /^(?:e?s|e?d|ing|ers?|ly)(?![A-Za-z])/i.exec(after);
        if (inflection) end += inflection[0].length;
        else ok = false;
      }
      if (ok && !spans.some((s) => start < s.end && end > s.start)) spans.push({ start, end });
      else re.lastIndex = start + 1;
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}

const STOP = new Set(
  ('about above after again against among before being below between could during every following from have into ' +
    'other should their there these this those through under until using what when where which while whose with within would').split(' '),
);

const grab = (text: string, re: RegExp): string[] =>
  [...text.matchAll(re)].map((m) => (m.slice(1).find(Boolean) ?? m[0]).trim());

/**
 * Many bank keywords are topic tags or exist in one language only. When none appears in the
 * prompt, fall back to wording that does: parts of those tags, then quoted terms, figures and jargon.
 */
function fallbackSpans(text: string, keywords: string[]): Span[] {
  const parts = keywords
    .flatMap((k) => (k ?? '').split(/[\s/,()（）:：=]+/))
    .filter((p) => !STOP.has(p.toLowerCase()))
    .filter((p) => p.length >= 4 || /^[A-Z][A-Z0-9&]+$|^\$\d|^\d.*[%x×R]$|[\u4e00-\u9fff]{2}/.test(p));
  const fromParts = findSpans(text, parts);
  if (fromParts.length) return fromParts;

  const cues = [
    ...grab(text, /「([^「」]{2,30})」|“([^“”]{2,30})”|"([^"]{2,40})"|‘([^‘’]{2,40})’|`([^`]{2,30})`/g),
    ...grab(text, /[-+−]?\$?\d(?:[\d,]*\d)?(?:\.\d+)?(?:[KMBkmb](?![A-Za-z])|\s?(?:%|×|bps|倍|點|点|手|口|日|天|個月|个月|年|分鐘|分钟)|[xRD](?![A-Za-z]))?/g),
    ...grab(text, /\b[A-Z][A-Z0-9&]+\b|\b[A-Z][a-z]+[A-Z][A-Za-z]*\b/g),
    ...grab(text, /（([A-Za-z][^（）]{1,30})）/g),
    ...grab(text, /唔係|不是|並非|并非|不屬於|不属于|除外|必須|必须|只有|最多|最少|最高|最低|最大|最小/g),
  ];
  const fromCues = findSpans(text, [...new Set(cues)].filter((c) => c.length >= 2)).slice(0, 8);
  if (fromCues.length) return fromCues;

  const longWords = grab(text, /\b[A-Za-z][A-Za-z-]{7,}\b/g).filter((w) => !STOP.has(w.toLowerCase()));
  const fromWords = findSpans(text, [...new Set(longWords)].sort((a, b) => b.length - a.length).slice(0, 3));
  if (fromWords.length) return fromWords;
  return findSpans(text, grab(text, /[A-Za-z]{3,}|高於|高于|低於|低于|通常|直接|最[\u4e00-\u9fff]{1,2}/g).slice(0, 3));
}

/** Escapes `text` and wraps key wording in highlight spans. */
export function highlightPrompt(text: string, keywords: string[]): string {
  let spans = findSpans(text, keywords);
  if (!spans.length) spans = fallbackSpans(text, keywords);
  let html = '';
  let at = 0;
  for (const { start, end } of spans) {
    html += escapeHtml(text.slice(at, start)) + `<span class="kw-hl">${escapeHtml(text.slice(start, end))}</span>`;
    at = end;
  }
  return html + escapeHtml(text.slice(at));
}

/** The game renders plain text, so drop the `**bold**` and `` `code` `` markers some bank entries carry. */
export function stripMarkdown(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
}
