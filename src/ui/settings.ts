import type { AppState } from '../app-state.ts';
import { dailyTarget, formatGrams, parsePositive } from '../domain/calc.ts';
import { backupStatusText } from './format.ts';
import { esc } from './html.ts';

const RATIOS = ['0.7', '0.8', '0.9', '1'] as const;

export function settingsScreen(state: AppState): string {
  const target = dailyTarget(state.settings.target_weight_lb, state.settings.protein_ratio);
  const presets = RATIOS.map((ratio) => {
    const pressed = ratiosMatch(ratio, state.settingsRatio);
    return `<button type="button" data-action="preset-ratio" data-value="${ratio}" aria-pressed="${pressed ? 'true' : 'false'}">${ratio === '1' ? '1.0' : ratio}</button>`;
  }).join('');

  return `<section class="screen" data-testid="screen-settings">
    <h2 class="section-title">Daily target</h2>
    <div class="target-card">
      <p class="target-kicker">Derived goal</p>
      <p class="target-number" data-testid="daily-target"><span data-bind="target-number">${esc(formatGrams(target))}</span> g</p>
      <p class="formula" data-bind="formula">${esc(formatGrams(state.settings.target_weight_lb))} lb × ${esc(formatGrams(state.settings.protein_ratio))} g/lb</p>
    </div>
    <label class="stack">
      <span>Body weight</span>
      <span class="field">
        <input data-field="weight" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${esc(state.settingsWeight)}" />
        <span class="suffix">lb</span>
      </span>
    </label>
    <label class="stack">
      <span>Protein ratio</span>
      <span class="field">
        <input data-field="ratio" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${esc(state.settingsRatio)}" />
        <span class="suffix">g/lb</span>
      </span>
    </label>
    <div class="presets" role="group" aria-label="Common ratios">${presets}</div>
    <p class="error" data-bind="settings-error">${esc(state.settingsError ?? '')}</p>

    <h2 class="section-title">Backup</h2>
    <p class="backup-status" data-testid="backup-status">${esc(backupStatusText(state.meta, new Date()))}</p>
    <p class="fine">JSON restores this log. CSV is a spreadsheet with one row per entry: date, time, food, servings, protein_g, note. On Android, export opens the share sheet so you can save straight to Drive.</p>
    <div class="action-stack">
      <button type="button" class="primary" data-action="export-json">Export JSON</button>
      <button type="button" class="secondary" data-action="export-csv">Export CSV</button>
      <button type="button" class="secondary" data-action="import-json">Import JSON</button>
      <input id="import-file" type="file" accept="application/json,.json" hidden />
    </div>
    <p class="fine foot">Entries, foods, and settings stay in this browser. Nothing is sent to a server. There is no account.</p>
  </section>`;
}

function ratiosMatch(preset: string, current: string): boolean {
  const left = parsePositive(preset);
  const right = parsePositive(current);
  return left !== null && right !== null && Math.abs(left - right) < 0.0001;
}
