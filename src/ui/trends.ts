import type { AppState, TrendRange } from '../app-state.ts';
import { averageGrams, dailySeries, dailyTarget, daysAtTarget, formatGrams, progress, roundTo, seriesEnding } from '../domain/calc.ts';
import { dateKeyFromDate } from '../domain/dates.ts';
import { chartMarkup } from './chart.ts';
import { formatShortDate, trendReadout } from './format.ts';
import { esc } from './html.ts';

const RANGES: TrendRange[] = [7, 30, 90];

export function trendsScreen(state: AppState): string {
  const today = dateKeyFromDate(new Date());
  const target = dailyTarget(state.settings.target_weight_lb, state.settings.protein_ratio);
  const { start, end } = seriesEnding(today, state.trendRange);
  const points = dailySeries(state.entries, start, end);
  const week = dailySeries(state.entries, seriesEnding(today, 7).start, today);
  const met = daysAtTarget(points, target);
  const logged = points.some((point) => point.grams > 0);

  const rows = [...points]
    .reverse()
    .map((point) => {
      const reached = progress(point.grams, target).met;
      const mark = point.grams <= 0 ? 'None' : reached ? 'Met' : 'Under';
      return `<li><span>${esc(formatShortDate(point.date))}</span><span class="${reached ? 'met' : ''}">${mark}</span><span>${esc(formatGrams(point.grams))} g</span></li>`;
    })
    .join('');

  return `<section class="screen" data-testid="screen-trends">
    <div class="seg" role="tablist" aria-label="Chart range">
      ${RANGES.map(
        (days) =>
          `<button type="button" role="tab" data-action="trend-range" data-value="${days}" aria-selected="${state.trendRange === days ? 'true' : 'false'}">${days} days</button>`,
      ).join('')}
    </div>
    <div class="stats">
      <div>
        <p class="stat-value" data-testid="week-average">${esc(formatGrams(roundTo(averageGrams(week), 0)))}</p>
        <p class="stat-label">7-day avg</p>
      </div>
      <div>
        <p class="stat-value" data-testid="days-at-target">${met}<span class="stat-of">/${points.length}</span></p>
        <p class="stat-label">Days at target</p>
      </div>
      <div>
        <p class="stat-value">${esc(formatGrams(target))}</p>
        <p class="stat-label">Target, g</p>
      </div>
    </div>
    <div class="chart-card">
      ${chartMarkup(points, target, state.trendFocus)}
      <p class="chart-caption">Dashed line is the current daily target, applied to every day.</p>
    </div>
    <p class="readout" data-testid="trend-readout">${esc(trendReadout(points, state.trendFocus, target, today))}</p>
    ${logged ? '' : '<p class="empty">No protein logged in this range yet.</p>'}
    <details class="day-list">
      <summary>Daily totals</summary>
      <ul>${rows}</ul>
    </details>
  </section>`;
}
