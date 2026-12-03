import type { AppState } from '../app-state.ts';
import { activeFoods, backupReminder, dailyTarget, formatGrams, progress, totalForDate } from '../domain/calc.ts';
import { addDays, dateKeyFromDate } from '../domain/dates.ts';
import type { LogEntry } from '../domain/types.ts';
import { backupBannerText, formatClock, formatShortDate, progressStatus } from './format.ts';
import { esc } from './html.ts';
import { ringMarkup } from './ring.ts';

export function todayScreen(state: AppState): string {
  const today = dateKeyFromDate(new Date());
  const target = dailyTarget(state.settings.target_weight_lb, state.settings.protein_ratio);
  const total = totalForDate(state.entries, state.dateKey);
  const stateProgress = progress(total, target);
  const percent = Math.min(999, Math.round(stateProgress.percent));
  const kicker = state.dateKey === today ? 'Today' : state.dateKey === addDays(today, -1) ? 'Yesterday' : '';
  const foods = activeFoods(state.foods);
  const logged = state.entries
    .filter((entry) => entry.date_key === state.dateKey)
    .sort((a, b) => b.logged_at.localeCompare(a.logged_at) || b.id.localeCompare(a.id));
  const banner = backupBannerText(state.meta, new Date());
  const reminder = backupReminder(state.meta, new Date());

  const foodRows =
    foods.length === 0
      ? '<p class="empty">All foods are hidden. Turn one back on under Foods.</p>'
      : foods
          .map(
            (food) => `<div class="adder">
              <button type="button" class="add-main" data-action="add-one" data-id="${esc(food.id)}" aria-label="Add 1 serving of ${esc(food.name)}, ${esc(formatGrams(food.protein_per_serving))} grams">
                <span class="add-copy">
                  <span class="add-name">${esc(food.name)}</span>
                  <span class="add-meta">${esc(food.serving_label)} · ${esc(formatGrams(food.protein_per_serving))} g</span>
                </span>
                <span class="add-plus" aria-hidden="true">+</span>
              </button>
              <button type="button" class="add-more" data-action="add-amount" data-id="${esc(food.id)}" aria-label="Other amounts for ${esc(food.name)}">±</button>
            </div>`,
          )
          .join('');

  const log =
    logged.length === 0
      ? `<p class="empty">${state.dateKey === today ? 'Nothing logged yet. Tap a food to add one serving.' : 'Nothing logged on this day.'}</p>`
      : `<ul class="log" data-testid="log">${logged.map((entry, index) => entryRow(entry, index, logged)).join('')}</ul>`;

  return `<section class="screen${stateProgress.met ? ' is-met' : ''}" data-testid="screen-today">
    <div class="datebar">
      <button type="button" class="nav-day" data-action="prev-day" aria-label="Previous day">‹</button>
      <div class="date-center">
        <label class="date-button">
          ${kicker ? `<span class="date-kicker">${kicker}</span>` : ''}
          <span class="date-main">${esc(formatShortDate(state.dateKey))}</span>
          <input type="date" value="${state.dateKey}" max="${today}" data-field="date" aria-label="Choose a day" />
        </label>
        ${state.dateKey === today ? '' : '<button type="button" class="today-jump" data-action="jump-today">Back to today</button>'}
      </div>
      <button type="button" class="nav-day" data-action="next-day" aria-label="Next day"${state.dateKey === today ? ' disabled' : ''}>›</button>
    </div>
    <div class="hero">
      <div class="ring-wrap">
        ${ringMarkup(stateProgress.ring, stateProgress.met)}
        <div class="ring-center">
          <p class="ring-grams" data-testid="progress-grams">${esc(formatGrams(total))}</p>
          <p class="ring-of">of ${esc(formatGrams(target))} g</p>
          <p class="ring-pct" data-testid="progress-percent">${percent}%</p>
        </div>
      </div>
      <p class="hero-status" data-testid="progress-status">${esc(progressStatus(stateProgress))}</p>
    </div>
    ${reminder.due ? `<button type="button" class="banner" data-action="nav" data-screen="settings">${esc(banner)}</button>` : ''}
    <h2 class="section-title">Add a serving</h2>
    <button type="button" class="custom-btn" data-action="add-custom"><span>Custom grams</span><span aria-hidden="true">+</span></button>
    <div class="adders">${foodRows}</div>
    <h2 class="section-title">${state.dateKey === today ? 'Log' : esc(formatShortDate(state.dateKey))}</h2>
    ${log}
  </section>`;
}

function entryRow(entry: LogEntry, index: number, all: LogEntry[]): string {
  const ref = entryRef(entry, index, all);
  const time = formatClock(entry.logged_at);
  const detail = entry.food_id
    ? `${time} · ${formatGrams(entry.servings)} × ${entry.serving_label}`
    : `${time} · custom grams`;
  const note = entry.note ? ` · ${entry.note}` : '';
  return `<li class="entry" data-testid="entry">
    <div class="entry-copy">
      <p class="entry-name">${esc(entry.food_name)}</p>
      <p class="entry-meta">${esc(detail + note)}</p>
    </div>
    <p class="entry-grams">${esc(formatGrams(entry.protein_g))} g</p>
    <button type="button" class="icon-btn" data-action="edit-entry" data-id="${esc(entry.id)}" aria-label="Edit ${esc(ref)}">${pencil()}</button>
    <button type="button" class="icon-btn" data-action="delete-entry" data-id="${esc(entry.id)}" aria-label="Delete ${esc(ref)}">${trash()}</button>
  </li>`;
}

function entryRef(entry: LogEntry, index: number, all: LogEntry[]): string {
  const base = `${entry.food_name}, ${formatGrams(entry.protein_g)} g at ${formatClock(entry.logged_at)}`;
  const same = all.filter(
    (item) => `${item.food_name}, ${formatGrams(item.protein_g)} g at ${formatClock(item.logged_at)}` === base,
  ).length;
  return same > 1 ? `${base} (${index + 1})` : base;
}

function pencil(): string {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4.2L19 9.2 14.8 5 4 15.8V20z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M13.2 6.6l4.2 4.2" stroke="currentColor" stroke-width="1.7"/></svg>';
}

function trash(): string {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
