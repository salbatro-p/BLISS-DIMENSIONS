/**
 * Bidi isolation for plain-text math inside Arabic (RTL) sentences
 * (v2.3, AUDIT Bug 3B): Latin/digit runs like `f(3)`, `x=3`, `[a,b]`,
 * `28/31` reorder or mirror when rendered as bare text in RTL.
 * Splitting them out lets the renderer wrap each run in
 * `<bdi dir="ltr">` so it reads left-to-right as written.
 */
export interface TextRun {
  text: string;
  /** True for a Latin/digit/math run that must be LTR-isolated. */
  ltr: boolean;
}

const LTR_RUN = /(?:[[(+\-][A-Za-z0-9]|[A-Za-z0-9%])[A-Za-z0-9\s.,=<>+\-*/^()[\]|%]*/g;

export function isolateRuns(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(LTR_RUN)) {
    const start = match.index;
    // Trailing spaces/punctuation belong to the surrounding sentence,
    // not to the math run (keeps Arabic punctuation placement sane).
    const trimmed = match[0].replace(/[\s.,]+$/, '');
    if (!trimmed) continue;
    if (start > last) runs.push({ text: text.slice(last, start), ltr: false });
    runs.push({ text: trimmed, ltr: true });
    last = start + trimmed.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), ltr: false });
  return runs.length > 0 ? runs : [{ text, ltr: false }];
}
