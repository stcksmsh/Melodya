import type { InputAdapter } from './types';

export interface MidiPort extends EventTarget {
  readonly id: string;
  readonly type: string;
  readonly state: string;
  readonly name: string | null;
}

export interface MidiAccess extends EventTarget {
  readonly inputs: { forEach(callback: (port: MidiPort) => void): void };
}

export type RequestMidiAccess = (options: { sysex: boolean }) => Promise<MidiAccess>;

/** The browser has no Web MIDI API. */
export class MidiUnsupportedError extends Error {
  override readonly name = 'MidiUnsupportedError';
}

/** The user or a browser policy refused access to MIDI devices. */
export class MidiDeniedError extends Error {
  override readonly name = 'MidiDeniedError';
}

/**
 * `onInputs` gets the names of the connected inputs when the input is ready and whenever
 * that list changes.
 */
export function midiInput(
  requestAccess: RequestMidiAccess | undefined = globalThis.navigator?.requestMIDIAccess?.bind(
    globalThis.navigator,
  ),
  onInputs?: (names: string[]) => void,
): InputAdapter {
  return (startMs, onNote) => {
    let stopped = false;
    let detachAll = () => {};

    const listen = async () => {
      if (!requestAccess) throw new MidiUnsupportedError('This browser has no Web MIDI support');
      let access: MidiAccess;
      try {
        access = await requestAccess({ sysex: false });
      } catch (error) {
        // Nobody is left to tell once the run is stopped.
        if (stopped) return;
        const name = (error as { name?: unknown } | null)?.name;
        if (name === 'SecurityError' || name === 'NotAllowedError') {
          throw new MidiDeniedError('MIDI access was denied', { cause: error });
        }
        throw error;
      }
      if (stopped) return;

      const attached = new Map<string, { name: string; detach(timeStamp: number): void }>();

      // Browsers fire statechange more than once per device, so only a changed list is passed on.
      let reported: string | undefined;
      const report = () => {
        if (stopped) return;
        const names = [...attached.values()].map((input) => input.name);
        const list = JSON.stringify(names);
        if (list === reported) return;
        reported = list;
        onInputs?.(names);
      };

      const attach = (port: MidiPort) => {
        if (attached.has(port.id)) return;
        // One entry per channel and pitch, so every 'on' can be matched by an 'off'.
        const held = new Set<number>();
        const onMessage = (event: Event) => {
          const { data, timeStamp } = event as MIDIMessageEvent;
          const [status, pitch, velocity] = data ?? [];
          if (status === undefined || pitch === undefined || velocity === undefined) return;
          const type = status & 0xf0;
          if ((type !== 0x90 && type !== 0x80) || pitch > 127 || velocity > 127) return;
          const key = (status & 0x0f) * 128 + pitch;
          const timeMs = timeStamp - startMs;
          if (stopped) return;
          if (type === 0x90 && velocity > 0) {
            held.add(key);
            onNote({ pitch, timeMs, kind: 'on', velocity });
          } else {
            held.delete(key);
            onNote({ pitch, timeMs, kind: 'off' });
          }
        };
        port.addEventListener('midimessage', onMessage);
        attached.set(port.id, {
          name: port.name || 'MIDI keyboard',
          detach(timeStamp) {
            port.removeEventListener('midimessage', onMessage);
            attached.delete(port.id);
            for (const key of held) {
              if (!stopped) onNote({ pitch: key % 128, timeMs: timeStamp - startMs, kind: 'off' });
            }
          },
        });
      };

      const onStateChange = (event: Event) => {
        const { port } = event as Event & { port: MidiPort };
        if (port.type !== 'input') return;
        if (port.state === 'connected') attach(port);
        else attached.get(port.id)?.detach(event.timeStamp);
        report();
      };

      access.addEventListener('statechange', onStateChange);
      detachAll = () => {
        access.removeEventListener('statechange', onStateChange);
        // `stopped` is already set, so detaching sends nothing.
        for (const input of attached.values()) input.detach(0);
      };
      access.inputs.forEach((port) => {
        if (port.state === 'connected') attach(port);
      });
      report();
    };

    return {
      ready: listen(),
      stop() {
        stopped = true;
        detachAll();
      },
    };
  };
}
