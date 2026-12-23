import { Delete } from 'lucide-react';

const KEYS: { label: string; insert: string }[] = [
  { label: '7', insert: '7' }, { label: '8', insert: '8' }, { label: '9', insert: '9' },
  { label: '÷', insert: '/' }, { label: 'x', insert: 'x' },
  { label: '4', insert: '4' }, { label: '5', insert: '5' }, { label: '6', insert: '6' },
  { label: '×', insert: '*' }, { label: 'x²', insert: '^2' },
  { label: '1', insert: '1' }, { label: '2', insert: '2' }, { label: '3', insert: '3' },
  { label: '−', insert: '-' }, { label: 'xⁿ', insert: '^' },
  { label: '0', insert: '0' }, { label: '.', insert: '.' }, { label: '(', insert: '(' },
  { label: '+', insert: '+' }, { label: ')', insert: ')' },
  { label: 'sin', insert: 'sin(' }, { label: 'cos', insert: 'cos(' },
  { label: 'ln', insert: 'ln(' }, { label: '√', insert: 'sqrt(' },
  { label: '|x|', insert: 'abs(' },
  { label: 'eˣ', insert: 'e^(' }, { label: 'π', insert: 'pi' },
  { label: '+C', insert: '+C' }, { label: 'tan', insert: 'tan(' },
  { label: '⌫', insert: '__DEL__' },
  { label: '[', insert: '[' }, { label: ']', insert: ']' },
  { label: ',', insert: ',' }, { label: '∞', insert: 'inf' },
  { label: 'e', insert: 'e' },
];

/** Bottom thumb-zone math keypad. The answer field uses inputmode="none". */
export function Keypad({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const press = (insert: string) => {
    if (insert === '__DEL__') onChange(value.slice(0, -1));
    else onChange(value + insert);
  };
  return (
    <div className="keypad" dir="ltr" role="group" aria-label="math keypad">
      {KEYS.map((k) => (
        <button
          key={k.label}
          type="button"
          className="key"
          onClick={() => press(k.insert)}
          aria-label={k.label === '⌫' ? 'delete' : k.label}
        >
          {k.label === '⌫' ? <Delete size={18} /> : k.label}
        </button>
      ))}
    </div>
  );
}
