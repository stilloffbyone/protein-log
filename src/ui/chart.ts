import { averageGrams, daysAtTarget, formatGrams, progress } from '../domain/calc.ts';
import type { DayPoint } from '../domain/types.ts';
import { esc } from './html.ts';
import { formatMonthDay, formatWeekday } from './format.ts';

export function chartMarkup(points: DayPoint[], target: number, focus: string | null): string {
  const width = 360;
  const height = 198;
  const padL = 38;
  const padR = 8;
  const padT = 12;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const peak = Math.max(target, ...points.map((point) => point.grams), 1);
  const maxY = niceMax(peak * 1.08);
  const yOf = (grams: number) => padT + innerH - (grams / maxY) * innerH;
  const count = Math.max(points.length, 1);
  const slot = innerW / count;
  const gap = count > 40 ? 1 : count > 14 ? 2 : 8;
  const barW = Math.max(1.25, slot - gap);
  const labels = labelIndexes(points.length);
  const aria = `Daily protein for ${points.length} days. Average ${formatGrams(averageGrams(points))} grams. ${daysAtTarget(points, target)} days at the ${formatGrams(target)} gram target.`;

  const columns = points
    .map((point, index) => {
      const x = padL + index * slot + (slot - barW) / 2;
      const heightPx = point.grams <= 0 ? 0 : Math.max(2, (point.grams / maxY) * innerH);
      const y = padT + innerH - heightPx;
      const met = progress(point.grams, target).met ? ' is-met' : '';
      const focused = point.date === focus ? ' is-focus' : '';
      const radius = barW >= 8 ? 3 : 1;
      const bar =
        heightPx > 0
          ? `<rect class="bar${met}${focused}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barW.toFixed(2)}" height="${heightPx.toFixed(2)}" rx="${radius}"></rect>`
          : '';
      return `<rect class="col${focused}" x="${x.toFixed(2)}" y="${padT}" width="${Math.max(barW, slot - 1).toFixed(2)}" height="${innerH}" data-action="focus-day" data-date="${point.date}"></rect>${bar}`;
    })
    .join('');

  const xLabels = labels
    .map((index) => {
      const point = points[index];
      if (!point) return '';
      const x = padL + index * slot + slot / 2;
      const text = points.length <= 7 ? formatWeekday(point.date) : formatMonthDay(point.date);
      return `<text class="chart-label" x="${x.toFixed(2)}" y="${height - 6}" text-anchor="middle">${esc(text)}</text>`;
    })
    .join('');

  const yValues = yTicks(maxY, target);
  const yLabels = yValues
    .map((value) => {
      const y = yOf(value);
      return `<text class="chart-label" x="${padL - 6}" y="${(y + 3).toFixed(2)}" text-anchor="end">${esc(formatGrams(value))}</text>`;
    })
    .join('');

  const targetLine =
    target > 0
      ? `<line class="chart-target" x1="${padL}" y1="${yOf(target).toFixed(2)}" x2="${width - padR}" y2="${yOf(target).toFixed(2)}"></line>`
      : '';

  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(aria)}">${yLabels}${targetLine}${columns}${xLabels}</svg>`;
}

function niceMax(value: number): number {
  if (value <= 0) return 10;
  const step = value <= 80 ? 10 : value <= 250 ? 20 : 50;
  return Math.ceil(value / step) * step;
}

function yTicks(maxY: number, target: number): number[] {
  const ticks = [0];
  if (target > maxY * 0.12) ticks.push(target);
  if (maxY - (ticks[ticks.length - 1] ?? 0) > maxY * 0.16) ticks.push(maxY);
  return ticks;
}

function labelIndexes(count: number): number[] {
  if (count === 0) return [];
  const step = count <= 7 ? 1 : count <= 31 ? 5 : 15;
  const indexes: number[] = [];
  for (let index = 0; index < count; index += step) indexes.push(index);
  const last = indexes[indexes.length - 1];
  if (last !== count - 1) {
    if (last !== undefined && count - 1 - last < Math.ceil(step / 2)) indexes.pop();
    indexes.push(count - 1);
  }
  return indexes;
}
