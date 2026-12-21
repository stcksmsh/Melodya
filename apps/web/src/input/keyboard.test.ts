import type { NoteEvent } from '@melodya/core';
import { describe, expect, it, vi } from 'vitest';
import { FakeTarget, fakeEvent } from './fakes';
import { keyboardInput } from './keyboard';

function started(startMs = 1000) {
  const target = new FakeTarget();
  const events: NoteEvent[] = [];
  const run = keyboardInput(target)(startMs, (event) => events.push(event));
  const send = (type: string, code: string, fields: object = {}, timeStamp = 1100) =>
    target.dispatchEvent(fakeEvent(type, timeStamp, { code, ...fields }));
  const down = (code: string, fields?: object, timeStamp?: number) =>
    send('keydown', code, fields, timeStamp);
  const up = (code: string, fields?: object, timeStamp?: number) =>
    send('keyup', code, fields, timeStamp);
  const tap = (code: string) => {
    down(code);
    up(code);
  };
  const pitches = () => events.filter((e) => e.kind === 'on').map((e) => e.pitch);
  return { target, events, run, down, up, tap, pitches };
}

const KEYS: [string, number][] = [
  ['KeyA', 60],
  ['KeyW', 61],
  ['KeyS', 62],
  ['KeyE', 63],
  ['KeyD', 64],
  ['KeyF', 65],
  ['KeyT', 66],
  ['KeyG', 67],
  ['KeyY', 68],
  ['KeyH', 69],
  ['KeyU', 70],
  ['KeyJ', 71],
  ['KeyK', 72],
];

describe('keyboardInput', () => {
  it.each(KEYS)('maps %s to %i, without velocity', (code, pitch) => {
    const { events, down, up } = started();
    down(code, {}, 1100);
    up(code, {}, 1250);
    expect(events).toStrictEqual([
      { pitch, timeMs: 100, kind: 'on' },
      { pitch, timeMs: 250, kind: 'off' },
    ]);
  });

  it('ignores unmapped keys', () => {
    const { events, tap } = started();
    for (const code of ['KeyQ', 'KeyR', 'KeyL', 'Space', 'toString']) tap(code);
    expect(events).toEqual([]);
  });

  it('takes event times from the event timeStamp, not the handler clock', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(999_999);
    const { events, down } = started(500);
    down('KeyA', {}, 512.5);
    now.mockRestore();
    expect(events.map((event) => event.timeMs)).toEqual([12.5]);
  });

  it('shifts the octave down to the lowest where every key is valid', () => {
    const { tap, pitches } = started();
    tap('KeyZ');
    tap('KeyA');
    for (let i = 0; i < 10; i++) tap('KeyZ');
    tap('KeyA');
    tap('KeyK');
    tap('KeyX');
    tap('KeyA');
    expect(pitches()).toEqual([48, 0, 12, 12]);
  });

  it('shifts the octave up to the highest where every key is valid', () => {
    const { tap, pitches } = started();
    tap('KeyX');
    tap('KeyA');
    for (let i = 0; i < 10; i++) tap('KeyX');
    tap('KeyA');
    tap('KeyK');
    tap('KeyZ');
    tap('KeyA');
    expect(pitches()).toEqual([72, 108, 120, 96]);
  });

  it('ignores auto-repeat', () => {
    const { events, down, tap, pitches } = started();
    down('KeyA');
    down('KeyA', { repeat: true });
    expect(events).toHaveLength(1);
    down('KeyX', { repeat: true });
    tap('KeyS');
    expect(pitches()).toEqual([60, 62]);
  });

  it.each(['ctrlKey', 'altKey', 'metaKey'])('ignores a press with %s', (modifier) => {
    const { events, down, tap, pitches } = started();
    down('KeyA', { [modifier]: true });
    down('KeyX', { [modifier]: true });
    expect(events).toEqual([]);
    tap('KeyA');
    expect(pitches()).toEqual([60]);
  });

  it.each([
    ['input', { tagName: 'INPUT' }],
    ['textarea', { tagName: 'TEXTAREA' }],
    ['select', { tagName: 'SELECT' }],
    ['contenteditable', { tagName: 'DIV', isContentEditable: true }],
  ])('ignores presses while %s has focus', (_, element) => {
    const { events, down, tap, pitches } = started();
    down('KeyA', { target: element });
    down('KeyX', { target: element });
    expect(events).toEqual([]);
    tap('KeyA');
    expect(pitches()).toEqual([60]);
  });

  it('still releases a held key after focus or modifiers change', () => {
    const { events, down, up } = started();
    down('KeyA');
    up('KeyA', { ctrlKey: true, target: { tagName: 'INPUT' } });
    expect(events.map((e) => e.kind)).toEqual(['on', 'off']);
  });

  it('releases every held key on window blur, once', () => {
    const { target, events, down, up } = started();
    down('KeyA');
    down('KeyD');
    events.length = 0;
    target.dispatchEvent(fakeEvent('blur', 1500));
    expect(events).toStrictEqual([
      { pitch: 60, timeMs: 500, kind: 'off' },
      { pitch: 64, timeMs: 500, kind: 'off' },
    ]);
    up('KeyA');
    expect(events).toHaveLength(2);
  });

  it('releases the started pitch after an octave change', () => {
    const { events, down, up, tap } = started();
    down('KeyA');
    tap('KeyX');
    up('KeyA');
    expect(events.map((e) => [e.kind, e.pitch])).toEqual([
      ['on', 60],
      ['off', 60],
    ]);
  });

  it('leaves no listener after stop, and can start again', () => {
    const { target, events, run, down, up } = started();
    down('KeyA');
    events.length = 0;
    run.stop();
    run.stop();
    expect(target.listenerCount).toBe(0);
    up('KeyA');
    down('KeyS');
    target.dispatchEvent(fakeEvent('blur', 1500));
    expect(events).toEqual([]);

    const again: NoteEvent[] = [];
    keyboardInput(target)(0, (event) => again.push(event));
    down('KeyS');
    expect(again).toHaveLength(1);
  });
});
