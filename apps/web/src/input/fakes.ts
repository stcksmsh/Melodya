/** An EventTarget that knows which listeners are still attached. */
export class FakeTarget extends EventTarget {
  private readonly live = new Map<string, Set<unknown>>();

  override addEventListener(...args: Parameters<EventTarget['addEventListener']>): void {
    const [type, listener] = args;
    this.live.set(type, (this.live.get(type) ?? new Set()).add(listener));
    super.addEventListener(...args);
  }

  override removeEventListener(...args: Parameters<EventTarget['removeEventListener']>): void {
    const [type, listener] = args;
    this.live.get(type)?.delete(listener);
    super.removeEventListener(...args);
  }

  get listenerCount(): number {
    return [...this.live.values()].reduce((sum, set) => sum + set.size, 0);
  }
}

/** A browser-like event with a chosen timeStamp and extra fields. */
export function fakeEvent(type: string, timeStamp: number, fields: object = {}): Event {
  const event = new Event(type);
  for (const [key, value] of Object.entries({ timeStamp, ...fields })) {
    Object.defineProperty(event, key, { value });
  }
  return event;
}
