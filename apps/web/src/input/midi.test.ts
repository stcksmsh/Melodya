import type { NoteEvent } from '@melodya/core';
import { describe, expect, it, vi } from 'vitest';
import { FakeTarget, fakeEvent } from './fakes';
import { midiInput, MidiDeniedError, MidiUnsupportedError } from './midi';

class FakePort extends FakeTarget {
  state = 'connected';
  constructor(
    readonly id: string,
    readonly type = 'input',
    readonly name: string | null = 'Keys',
  ) {
    super();
  }
  send(timeStamp: number, ...bytes: number[]) {
    this.dispatchEvent(fakeEvent('midimessage', timeStamp, { data: new Uint8Array(bytes) }));
  }
}

class FakeAccess extends FakeTarget {
  readonly inputs = new Map<string, FakePort>();
  constructor(...ports: FakePort[]) {
    super();
    for (const port of ports) this.inputs.set(port.id, port);
  }
  change(port: FakePort, state: string, timeStamp: number) {
    port.state = state;
    this.dispatchEvent(fakeEvent('statechange', timeStamp, { port }));
  }
}

async function started(access: FakeAccess, startMs = 1000) {
  const events: NoteEvent[] = [];
  const run = midiInput(async () => access)(startMs, (event) => events.push(event));
  await run.ready;
  return { run, events };
}

describe('midiInput', () => {
  it('turns recorded messages into exactly the expected events', async () => {
    const port = new FakePort('a');
    const { events } = await started(new FakeAccess(port));
    const recorded: [number, ...number[]][] = [
      [1100, 0x90, 60, 100], // on, channel 1
      [1150, 0x91, 64, 1], // on, channel 2
      [1200, 0xb0, 64, 127], // control change
      [1210, 0xe0, 0, 64], // pitch bend
      [1220, 0xf8], // clock
      [1300, 0x80, 60, 40], // off with release velocity
      [1400, 0x91, 64, 0], // on with velocity 0
    ];
    for (const [time, ...bytes] of recorded) port.send(time, ...bytes);
    expect(events).toStrictEqual([
      { pitch: 60, timeMs: 100, kind: 'on', velocity: 100 },
      { pitch: 64, timeMs: 150, kind: 'on', velocity: 1 },
      { pitch: 60, timeMs: 300, kind: 'off' },
      { pitch: 64, timeMs: 400, kind: 'off' },
    ]);
  });

  it('takes event times from the event timeStamp, not the handler clock', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(999_999);
    const port = new FakePort('a');
    const { events } = await started(new FakeAccess(port), 500);
    port.send(512.5, 0x90, 60, 80);
    now.mockRestore();
    expect(events.map((event) => event.timeMs)).toEqual([12.5]);
  });

  it('asks for access without sysex', async () => {
    const request = vi.fn(async () => new FakeAccess());
    await midiInput(request)(0, () => {}).ready;
    expect(request).toHaveBeenCalledWith({ sysex: false });
  });

  it('starts with no device and hears one plugged in later, once', async () => {
    const access = new FakeAccess();
    const { events } = await started(access);
    const port = new FakePort('late');
    access.change(port, 'connected', 1010);
    access.change(port, 'connected', 1011); // opening a port fires a second statechange
    port.send(1020, 0x90, 60, 90);
    expect(events).toStrictEqual([{ pitch: 60, timeMs: 20, kind: 'on', velocity: 90 }]);
  });

  it('ignores output ports', async () => {
    const access = new FakeAccess();
    await started(access);
    const output = new FakePort('out', 'output');
    access.change(output, 'connected', 1010);
    expect(output.listenerCount).toBe(0);
  });

  it('releases the held notes of an unplugged device only', async () => {
    const first = new FakePort('a');
    const second = new FakePort('b');
    const access = new FakeAccess(first, second);
    const { events } = await started(access);
    first.send(1001, 0x90, 60, 90);
    first.send(1002, 0x91, 60, 90);
    first.send(1003, 0x90, 62, 90);
    first.send(1004, 0x80, 62, 0);
    second.send(1005, 0x90, 70, 90);
    events.length = 0;

    access.change(first, 'disconnected', 2000);
    expect(events).toStrictEqual([
      { pitch: 60, timeMs: 1000, kind: 'off' },
      { pitch: 60, timeMs: 1000, kind: 'off' },
    ]);
    expect(first.listenerCount).toBe(0);

    events.length = 0;
    access.change(first, 'connected', 2100);
    first.send(2200, 0x90, 65, 50);
    expect(events).toStrictEqual([{ pitch: 65, timeMs: 1200, kind: 'on', velocity: 50 }]);
  });

  it('tells a missing Web MIDI apart from denied permission', async () => {
    // Node's navigator has no requestMIDIAccess, like a browser without Web MIDI.
    await expect(midiInput()(0, () => {}).ready).rejects.toBeInstanceOf(MidiUnsupportedError);
    for (const name of ['SecurityError', 'NotAllowedError']) {
      const denied = midiInput(() => Promise.reject(new DOMException('no', name)));
      await expect(denied(0, () => {}).ready).rejects.toBeInstanceOf(MidiDeniedError);
    }
    expect(new MidiDeniedError()).not.toBeInstanceOf(MidiUnsupportedError);
  });

  it('passes other failures through', async () => {
    const failure = new DOMException('broken', 'InvalidStateError');
    await expect(midiInput(() => Promise.reject(failure))(0, () => {}).ready).rejects.toBe(failure);
  });

  it('leaves no listener after stop, and can start again', async () => {
    const port = new FakePort('a');
    const access = new FakeAccess(port);
    const { run, events } = await started(access);
    port.send(1001, 0x90, 60, 90);
    events.length = 0;
    run.stop();
    run.stop();
    expect(access.listenerCount + port.listenerCount).toBe(0);
    port.send(1002, 0x80, 60, 0);
    access.change(port, 'disconnected', 1003);
    expect(events).toEqual([]);

    port.state = 'connected';
    const again = await started(access);
    port.send(1004, 0x90, 61, 90);
    expect(again.events).toHaveLength(1);
  });

  it('attaches nothing when stopped while the permission prompt is open', async () => {
    const port = new FakePort('a');
    const access = new FakeAccess(port);
    let grant: (access: FakeAccess) => void = () => {};
    const prompt = new Promise<FakeAccess>((resolve) => (grant = resolve));
    const events: NoteEvent[] = [];
    const run = midiInput(() => prompt)(0, (event) => events.push(event));
    run.stop();
    grant(access);
    await run.ready;
    expect(access.listenerCount + port.listenerCount).toBe(0);
    port.send(1, 0x90, 60, 90);
    expect(events).toEqual([]);
  });

  it('does not report a refusal that arrives after stop', async () => {
    const run = midiInput(() => Promise.reject(new DOMException('no', 'SecurityError')))(
      0,
      () => {},
    );
    run.stop();
    await expect(run.ready).resolves.toBeUndefined();
  });
});

async function watched(access: FakeAccess) {
  const lists: string[][] = [];
  const events: NoteEvent[] = [];
  const run = midiInput(
    async () => access,
    (names) => lists.push(names),
  )(1000, (event) => events.push(event));
  await run.ready;
  return { run, lists, events };
}

const port = (id: string, name: string | null) => new FakePort(id, 'input', name);

describe('midiInput connected inputs', () => {
  it('reports the one device present at the start, once', async () => {
    const access = new FakeAccess(port('a', 'Piano'));
    const { lists } = await watched(access);
    access.change(new FakePort('out', 'output', 'Synth'), 'connected', 1010);
    expect(lists).toStrictEqual([['Piano']]);
  });

  it('reports an empty list when there is no device', async () => {
    const { lists } = await watched(new FakeAccess());
    expect(lists).toStrictEqual([[]]);
  });

  it('reports a plug and an unplug once each, however many events fire', async () => {
    const access = new FakeAccess();
    const { lists } = await watched(access);
    const piano = port('a', 'Piano');
    access.change(piano, 'connected', 1010);
    access.change(piano, 'connected', 1011);
    expect(lists).toStrictEqual([[], ['Piano']]);
    access.change(piano, 'disconnected', 1020);
    access.change(piano, 'disconnected', 1021);
    expect(lists).toStrictEqual([[], ['Piano'], []]);
  });

  it('calls a port with a null or empty name "MIDI keyboard"', async () => {
    const { lists } = await watched(new FakeAccess(port('a', null), port('b', '')));
    expect(lists).toStrictEqual([['MIDI keyboard', 'MIDI keyboard']]);
  });

  it('lists both of two devices with the same name', async () => {
    const second = port('b', 'Piano');
    const access = new FakeAccess(port('a', 'Piano'), second);
    const { lists } = await watched(access);
    access.change(second, 'disconnected', 1010);
    expect(lists).toStrictEqual([['Piano', 'Piano'], ['Piano']]);
  });

  it('reports a replugged device gone, then back, and hears it again', async () => {
    const piano = port('a', 'Piano');
    const access = new FakeAccess(piano);
    const { lists, events } = await watched(access);
    access.change(piano, 'disconnected', 1010);
    access.change(piano, 'connected', 1020);
    piano.send(1030, 0x90, 60, 90);
    expect(lists).toStrictEqual([['Piano'], [], ['Piano']]);
    expect(events).toStrictEqual([{ pitch: 60, timeMs: 30, kind: 'on', velocity: 90 }]);
  });

  it('reports nothing after stop', async () => {
    const piano = port('a', 'Piano');
    const access = new FakeAccess(piano);
    const { run, lists } = await watched(access);
    run.stop();
    access.change(piano, 'disconnected', 1010);
    access.change(port('b', 'Organ'), 'connected', 1020);
    expect(lists).toStrictEqual([['Piano']]);
  });

  it('reports nothing when a release during an unplug stops the run', async () => {
    const piano = port('a', 'Piano');
    const access = new FakeAccess(piano);
    const lists: string[][] = [];
    const run = midiInput(
      async () => access,
      (names) => lists.push(names),
    )(1000, (event) => {
      if (event.kind === 'off') run.stop();
    });
    await run.ready;
    piano.send(1001, 0x90, 60, 90);
    access.change(piano, 'disconnected', 1010);
    expect(lists).toStrictEqual([['Piano']]);
  });

  it('reports nothing when stopped while the permission prompt is open', async () => {
    const access = new FakeAccess(port('a', 'Piano'));
    let grant: (access: FakeAccess) => void = () => {};
    const prompt = new Promise<FakeAccess>((resolve) => (grant = resolve));
    const lists: string[][] = [];
    const run = midiInput(
      () => prompt,
      (names) => lists.push(names),
    )(0, () => {});
    run.stop();
    grant(access);
    await run.ready;
    expect(lists).toEqual([]);
  });
});
