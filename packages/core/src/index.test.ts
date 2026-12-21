import { describe, expect, it } from 'vitest';
import { noteName } from './index';

describe('noteName', () => {
  it('names notes in scientific pitch notation', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(69)).toBe('A4');
    expect(noteName(61)).toBe('C#4');
    expect(noteName(0)).toBe('C-1');
    expect(noteName(127)).toBe('G9');
  });

  it('rejects values that are not MIDI note numbers', () => {
    expect(() => noteName(128)).toThrow(RangeError);
    expect(() => noteName(-1)).toThrow(RangeError);
    expect(() => noteName(60.5)).toThrow(RangeError);
  });
});
