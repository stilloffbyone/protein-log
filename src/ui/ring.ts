export function ringMarkup(ratio: number, met: boolean): string {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, ratio));
  const offset = circumference * (1 - clamped);
  const value =
    clamped > 0.004
      ? `<circle class="ring-value${met ? ' is-met' : ''}" cx="60" cy="60" r="${radius}" stroke-dasharray="${circumference.toFixed(3)}" stroke-dashoffset="${offset.toFixed(3)}" transform="rotate(-90 60 60)"></circle>`
      : '';
  return `<svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="${radius}"></circle>${value}</svg>`;
}
