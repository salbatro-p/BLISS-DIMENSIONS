import { Tex, MixedText } from './Tex';
import type { VisualKind, WhyCard as WhyCardData } from '../lib/why';
import type { Lang } from '../lib/types';

/**
 * v2.6 why-card renderer (plan §3.1 five layers + rebuild/exam cue).
 * Visuals are drawn parametric SVG (no new assets, M12-cheap); every
 * visual carries the intuition sentence as its text equivalent.
 */
export function WhyVisual({ kind, label }: {
  kind: VisualKind; label: string;
}) {
  const common = {
    viewBox: '0 0 200 110', role: 'img' as const,
    'aria-label': label, className: 'why-visual',
  };
  switch (kind) {
    case 'unit-circle':
      return (
        <svg {...common}>
          <circle cx="100" cy="55" r="42" fill="none"
            stroke="currentColor" strokeWidth="2" />
          <line x1="58" y1="55" x2="142" y2="55" stroke="currentColor" />
          <line x1="100" y1="13" x2="100" y2="97" stroke="currentColor" />
          <line x1="100" y1="55" x2="130" y2="25" stroke="#e8590c"
            strokeWidth="3" />
          <line x1="130" y1="25" x2="130" y2="55" stroke="#1971c2"
            strokeWidth="3" strokeDasharray="4 3" />
          <circle cx="130" cy="25" r="4" fill="#e8590c" />
        </svg>
      );
    case 'area-product':
      return (
        <svg {...common}>
          <rect x="45" y="25" width="90" height="60" fill="#ffd8a8" />
          <rect x="135" y="25" width="22" height="60" fill="#ffa94d" />
          <rect x="45" y="85" width="90" height="16" fill="#74c0fc" />
          <rect x="135" y="85" width="22" height="16" fill="#e8590c" />
          <text fill="currentColor" x="80" y="60" fontSize="13">u·v</text>
          <text fill="currentColor" x="137" y="60" fontSize="11">u dv</text>
          <text fill="currentColor" x="75" y="97" fontSize="11">v du</text>
        </svg>
      );
    case 'gear-ratio':
      return (
        <svg {...common}>
          <circle cx="70" cy="55" r="30" fill="none"
            stroke="#1971c2" strokeWidth="6" strokeDasharray="8 6" />
          <circle cx="128" cy="55" r="20" fill="none"
            stroke="#e8590c" strokeWidth="6" strokeDasharray="7 5" />
          <text fill="currentColor" x="58" y="60" fontSize="12">g</text>
          <text fill="currentColor" x="114" y="60" fontSize="12">f</text>
        </svg>
      );
    case 'mirror-line':
      return (
        <svg {...common}>
          <line x1="35" y1="95" x2="165" y2="15" stroke="currentColor"
            strokeDasharray="5 4" />
          <path d="M40 90 Q110 88 160 30" fill="none"
            stroke="#1971c2" strokeWidth="3" />
          <path d="M40 90 Q42 30 160 22" fill="none"
            stroke="#e8590c" strokeWidth="3" />
          <text fill="currentColor" x="150" y="14" fontSize="12">y=x</text>
        </svg>
      );
    case 'approach-arrows':
      return (
        <svg {...common}>
          <line x1="20" y1="60" x2="180" y2="60" stroke="currentColor" />
          <circle cx="100" cy="60" r="6" fill="none"
            stroke="#e8590c" strokeWidth="3" />
          <path d="M35 45 L88 55 M165 45 L112 55" stroke="#1971c2"
            strokeWidth="3" fill="none" />
          <text fill="currentColor" x="92" y="40" fontSize="13">a</text>
        </svg>
      );
    case 'zoom-corner':
      return (
        <svg {...common}>
          <path d="M35 25 L100 88 L165 25" fill="none"
            stroke="#e8590c" strokeWidth="3" />
          <circle cx="100" cy="88" r="14" fill="none"
            stroke="#1971c2" strokeDasharray="4 3" />
        </svg>
      );
    case 'area-rectangles':
      return (
        <svg {...common}>
          <path d="M25 90 Q100 20 175 45 L175 90 Z" fill="#d3f9d8" />
          {[45, 75, 105, 135].map((x, i) => (
            <rect key={x} x={x} y={62 - i * 6} width="24"
              height={28 + i * 6} fill="#69db7c" opacity="0.75" />
          ))}
          <path d="M25 90 Q100 20 175 45" fill="none"
            stroke="#2b8a3e" strokeWidth="3" />
        </svg>
      );
    case 'compound-steps':
      return (
        <svg {...common}>
          <path d="M25 92 L70 92 L70 72 L115 72 L115 48 L160 48 L160 20"
            fill="none" stroke="#1971c2" strokeWidth="3" />
          <path d="M25 92 Q120 85 170 18" fill="none"
            stroke="#e8590c" strokeWidth="3" />
        </svg>
      );
    case 'sign-table':
      return (
        <svg {...common}>
          <line x1="20" y1="60" x2="180" y2="60" stroke="currentColor"
            strokeWidth="2" />
          {[70, 130].map((x) => (
            <circle key={x} cx={x} cy="60" r="5" fill="#e8590c" />
          ))}
          <text fill="currentColor" x="38" y="45" fontSize="16">−</text>
          <text fill="currentColor" x="95" y="45" fontSize="16">+</text>
          <text fill="currentColor" x="150" y="45" fontSize="16">−</text>
        </svg>
      );
    case 'domain-bar':
      return (
        <svg {...common}>
          <line x1="20" y1="60" x2="180" y2="60" stroke="currentColor"
            strokeWidth="2" />
          <rect x="60" y="50" width="80" height="20" fill="#74c0fc" />
          <circle cx="60" cy="60" r="6" fill="white"
            stroke="#1971c2" strokeWidth="3" />
          <circle cx="140" cy="60" r="6" fill="#1971c2" />
        </svg>
      );
    case 'slope-field-strip':
      return (
        <svg {...common}>
          {[35, 70, 105, 140].map((x, i) => (
            <line key={x} x1={x - 12} y1={85 - i * 14} x2={x + 12}
              y2={70 - i * 14} stroke="#1971c2" strokeWidth="3" />
          ))}
          <path d="M20 92 Q100 70 180 22" fill="none"
            stroke="#e8590c" strokeWidth="2" strokeDasharray="5 4" />
        </svg>
      );
    case 'graph-transform':
      return (
        <svg {...common}>
          <path d="M30 88 Q70 30 105 88" fill="none"
            stroke="#adb5bd" strokeWidth="3" />
          <path d="M75 88 Q115 30 150 88" fill="none"
            stroke="#e8590c" strokeWidth="3" />
          <path d="M105 55 L140 55" stroke="#1971c2" strokeWidth="3" />
        </svg>
      );
    case 'tangent-secant':
    default:
      return (
        <svg {...common}>
          <path d="M25 92 Q100 15 175 40" fill="none"
            stroke="#1971c2" strokeWidth="3" />
          <line x1="45" y1="80" x2="150" y2="38" stroke="#adb5bd"
            strokeWidth="2" strokeDasharray="5 4" />
          <line x1="55" y1="92" x2="140" y2="28" stroke="#e8590c"
            strokeWidth="3" />
          <circle cx="98" cy="52" r="4" fill="#e8590c" />
        </svg>
      );
  }
}

const HEADS = {
  intuition: { tr: 'Neden doğru?', ar: 'لماذا هو صحيح؟' },
  derivation: { tr: 'Nasıl doğar?', ar: 'كيف يولد؟' },
  breaks: { tr: 'Nerede kırılır?', ar: 'أين ينكسر؟' },
  trap: { tr: 'Tuzak ve onarım', ar: 'الفخ والإصلاح' },
  rebuild: { tr: 'Unutursan yeniden kur', ar: 'إن نسيت فأعد البناء' },
  exam: { tr: 'Sınavda tanı', ar: 'تعرف عليه في الامتحان' },
};

export function WhyCard({ card, lang, compact = false,
  hideGeometry = false }: {
  card: WhyCardData; lang: Lang; compact?: boolean;
  hideGeometry?: boolean;
}) {
  const loc = (v: { tr: string; ar: string }) =>
    lang === 'tr' ? v.tr : v.ar;
  return (
    <div className="why-card" data-testid={`why-card-${card.id}`}
      data-tier={card.tier}>
      <h4>{HEADS.intuition[lang]}</h4>
      <p><MixedText text={loc(card.intuition)} /></p>
      {card.visual && (
        <WhyVisual kind={card.visual.kind} label={loc(card.intuition)} />
      )}
      {!hideGeometry && (<p className="why-geometry"><MixedText text={loc(card.geometry)} /></p>)}
      {!compact && (
        <>
          <h4>{HEADS.derivation[lang]}</h4>
          <ol className="why-derivation">
            {card.derivation.map((s, i) => (
              <li key={i}>
                <span dir="ltr"><Tex tex={s.tex} block /></span>
                <small><MixedText text={loc(s.because)} /></small>
              </li>
            ))}
          </ol>
          <h4>{HEADS.breaks[lang]}</h4>
          <span dir="ltr"><Tex tex={card.condition.tex} block /></span>
          <p><MixedText text={loc(card.condition.rationale)} /></p>
          <span dir="ltr">
            <Tex tex={card.condition.counterexample.tex} block />
          </span>
          <p><MixedText
            text={loc(card.condition.counterexample.breaks)} /></p>
          <h4>{HEADS.trap[lang]}</h4>
          <span dir="ltr" className="why-wrong">
            <Tex tex={card.misconception.wrongTex} block />
          </span>
          <p><MixedText text={loc(card.misconception.tempting)} /></p>
          <span dir="ltr" className="why-repair">
            <Tex tex={card.misconception.repairTex} block />
          </span>
          <p><MixedText text={loc(card.misconception.repair)} /></p>
        </>
      )}
      <p className="why-rebuild">
        <strong>{HEADS.rebuild[lang]}:</strong>{' '}
        <MixedText text={loc(card.rebuild)} />
      </p>
      <p className="why-exam">
        <strong>{HEADS.exam[lang]}:</strong>{' '}
        <MixedText text={loc(card.examCue)} />
      </p>
    </div>
  );
}
