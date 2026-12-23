import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { isolateRuns } from '../lib/bidi';

/**
 * KaTeX rendering, locally bundled fonts/CSS, trust disabled (XSS-safe).
 * v2.3: formulas are always LTR + bidi-isolated (AUDIT Bug 3B), and in
 * dev builds invalid TeX throws loudly instead of rendering red source
 * — the parse-gate test keeps production input valid.
 */
export function Tex({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: block,
        throwOnError: import.meta.env.DEV,
        trust: false,
        strict: 'ignore',
      }),
    [tex, block],
  );
  return (
    <span
      className={block ? 'tex-block' : 'tex-inline'}
      dir="ltr"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Renders text with inline $...$ LaTeX segments. Plain segments get
 * their Latin/digit math runs bidi-isolated so Arabic sentences keep
 * `f(3)` / `x=3` / `[a,b]` in the written order.
 */
export function MixedText({ text }: { text: string }) {
  const parts = text.split(/\$([^$]+)\$/g);
  return (
    <span>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <bdi key={i} dir="ltr">
            <Tex tex={part} />
          </bdi>
        ) : (
          <span key={i}>
            {isolateRuns(part).map((run, j) =>
              run.ltr ? (
                <bdi key={j} dir="ltr">{run.text}</bdi>
              ) : (
                <span key={j}>{run.text}</span>
              ),
            )}
          </span>
        ),
      )}
    </span>
  );
}
