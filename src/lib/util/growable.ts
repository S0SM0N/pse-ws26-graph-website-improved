/** Append-only Uint32Array with amortised O(1) push (avoids boxed JS arrays for huge edge lists). */
export class GrowableUint32Array {
  private buf: Uint32Array;
  length = 0;

  constructor(initialCapacity = 1024) {
    this.buf = new Uint32Array(Math.max(2, initialCapacity));
  }

  private ensure(extra: number) {
    if (this.length + extra <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.length + extra) cap *= 2;
    const next = new Uint32Array(cap);
    next.set(this.buf.subarray(0, this.length));
    this.buf = next;
  }

  push(v: number) {
    this.ensure(1);
    this.buf[this.length++] = v;
  }

  push2(a: number, b: number) {
    this.ensure(2);
    this.buf[this.length++] = a;
    this.buf[this.length++] = b;
  }

  /** Returns a tightly sized copy. */
  toArray(): Uint32Array {
    return this.buf.slice(0, this.length);
  }
}
