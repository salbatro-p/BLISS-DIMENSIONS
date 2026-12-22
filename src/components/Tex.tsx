import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** KaTeX rendering, locally bundled fonts/CSS, trust disabled (XSS-safe). */
export function Tex({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: block,
        throwOnError: false,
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

/** Renders text with inline $...$ LaTeX segments. */
export function MixedText({ text }: { text: string }) {
  const parts = text.split(/\$([^$]+)\$/g);
  return (
    <span>
      {parts.map((part, i) =>
        i % 2 === 1 ? <Tex key={i} tex={part} /> : <span key={i}>{part}</span>,
      )}
    </span>
  );
}
