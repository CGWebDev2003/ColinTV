/**
 * Sammelt Ziffern wie bei einer Fernbedienung: Nach `delayMs` ohne weitere Eingabe
 * (oder sofort per `commit()`) wird die Zahl gemeldet und der Puffer geleert.
 */
export class DigitBuffer {
  private digits = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly onCommit: (n: number) => void,
    private readonly delayMs = 1500,
    private readonly maxDigits = 4,
  ) {}

  get value(): string {
    return this.digits;
  }

  /** Hängt eine Ziffer an (eine führende Null zählt nicht) und gibt den Pufferinhalt zurück. */
  push(d: number): string {
    if (this.digits === '' && d === 0) return this.digits;
    if (this.digits.length < this.maxDigits) this.digits += String(d);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.commit(), this.delayMs);
    return this.digits;
  }

  commit(): void {
    const digits = this.digits;
    this.clear();
    if (digits !== '') this.onCommit(Number(digits));
  }

  clear(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.digits = '';
  }
}
