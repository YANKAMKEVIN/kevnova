const WINDOW = 90;
const QUALITY: readonly number[] = [1, 0.8, 0.62];

/** Surveille le temps par image et baisse la résolution si l'appareil n'arrive plus à tenir 60 i/s. */
export class PerfGovernor {
  /** Tampon circulaire des dernières durées d'image (aucun tableau qui grossit ou se décale à chaque image). */
  private readonly samples = new Float64Array(WINDOW);
  private n = 0;
  private head = 0;
  private cooldown = 120;
  level = 0;
  fps = 60;

  /** Renvoie true si le niveau de qualité vient de changer. */
  sample(dtMs: number): boolean {
    this.samples[this.head] = dtMs;
    this.head = (this.head + 1) % WINDOW;
    if (this.n < WINDOW) this.n++;
    let sum = 0;
    for (let i = 0; i < this.n; i++) sum += this.samples[i]!;
    const avg = sum / this.n;
    this.fps = 1000 / Math.max(1, avg);
    if (--this.cooldown > 0 || this.n < WINDOW) return false;
    if (avg > 19.5 && this.level < 2) {
      this.level++;
      this.cooldown = 180;
      this.n = 0;
      this.head = 0;
      return true;
    }
    return false;
  }

  get quality(): number {
    return QUALITY[this.level]!;
  }
}
