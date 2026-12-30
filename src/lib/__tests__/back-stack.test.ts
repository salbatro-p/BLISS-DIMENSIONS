import { describe, expect, it } from 'vitest';
import { consumeBack, registerBackHandler } from '../backStack';

describe('back stack (v3.8: back closes layers singly)', () => {
  it('no layer open -> not consumed (App may navigate)', () => {
    expect(consumeBack()).toBe(false);
  });

  it('topmost handler wins and consumes exactly once', () => {
    const closed: string[] = [];
    const off1 = registerBackHandler(() => { closed.push('drawer'); return true; });
    const off2 = registerBackHandler(() => { closed.push('map'); return true; });
    expect(consumeBack()).toBe(true);
    expect(closed).toEqual(['map']);
    off2();
    expect(consumeBack()).toBe(true);
    expect(closed).toEqual(['map', 'drawer']);
    off1();
    expect(consumeBack()).toBe(false);
  });

  it('handler returning false falls through to the next layer', () => {
    const off1 = registerBackHandler(() => true);
    const off2 = registerBackHandler(() => false);
    expect(consumeBack()).toBe(true);
    off1(); off2();
  });
});
