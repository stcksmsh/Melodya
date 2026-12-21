import type { InputAdapter } from './types';

/** Semitones above the base note, keyed by `KeyboardEvent.code` so every layout works. */
const SEMITONES: Readonly<Record<string, number>> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
};

const DEFAULT_BASE = 60;
const HIGHEST_OFFSET = 12;

function isEditable(target: EventTarget | null): boolean {
  const element = target as { tagName?: string; isContentEditable?: boolean } | null;
  return (
    element?.isContentEditable === true || /^(INPUT|TEXTAREA|SELECT)$/.test(element?.tagName ?? '')
  );
}

export function keyboardInput(target: EventTarget = window): InputAdapter {
  return (startMs, onNote) => {
    let stopped = false;
    let base = DEFAULT_BASE;
    // The pitch each held key started, which an octave change must not alter.
    const held = new Map<string, number>();

    const release = (code: string, timeStamp: number) => {
      const pitch = held.get(code);
      if (pitch === undefined) return;
      held.delete(code);
      if (!stopped) onNote({ pitch, timeMs: timeStamp - startMs, kind: 'off' });
    };

    const onKeyDown = (event: Event) => {
      const { code, repeat, ctrlKey, altKey, metaKey } = event as KeyboardEvent;
      if (stopped || repeat || ctrlKey || altKey || metaKey || isEditable(event.target)) return;
      if (code === 'KeyZ') {
        if (base - 12 >= 0) base -= 12;
      } else if (code === 'KeyX') {
        if (base + 12 + HIGHEST_OFFSET <= 127) base += 12;
      } else if (Object.hasOwn(SEMITONES, code) && !held.has(code)) {
        const pitch = base + SEMITONES[code]!;
        held.set(code, pitch);
        onNote({ pitch, timeMs: event.timeStamp - startMs, kind: 'on' });
      }
    };
    // Releases are never filtered: a note that started has to end.
    const onKeyUp = (event: Event) => release((event as KeyboardEvent).code, event.timeStamp);
    // The keyup of a key released in another window never arrives.
    const onBlur = (event: Event) => {
      for (const code of [...held.keys()]) release(code, event.timeStamp);
    };

    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);

    return {
      ready: Promise.resolve(),
      stop() {
        stopped = true;
        target.removeEventListener('keydown', onKeyDown);
        target.removeEventListener('keyup', onKeyUp);
        target.removeEventListener('blur', onBlur);
      },
    };
  };
}
