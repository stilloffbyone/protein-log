import type { AppState } from '../app-state.ts';
import { formatGrams } from '../domain/calc.ts';
import { esc } from './html.ts';
import { perServing, sheetPreview, sheetSubmitLabel } from './sheet.ts';

export function overlayMarkup(state: AppState): string {
  const parts: string[] = [];
  if (state.sheet || state.confirm) {
    parts.push('<button type="button" class="backdrop" data-action="dismiss-overlay" aria-label="Close"></button>');
  }
  if (state.sheet) parts.push(sheetMarkup(state));
  if (state.confirm) parts.push(confirmMarkup(state));
  if (state.toast) parts.push(toastMarkup(state));
  return parts.join('');
}

function sheetMarkup(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return '';
  const modal = state.confirm ? 'false' : 'true';
  return `<div class="sheet" role="dialog" aria-modal="${modal}" aria-labelledby="sheet-title" data-sheet-key="${esc(sheetKey(state))}">
    <header class="sheet-head">
      <div>
        <h2 id="sheet-title">${esc(sheetTitle(state))}</h2>
        <p class="sheet-sub">${esc(sheetSubtitle(state))}</p>
      </div>
      <button type="button" class="icon-btn close-x" data-action="close-overlay" aria-label="Close">✕</button>
    </header>
    <div class="sheet-body">${sheetBody(state)}</div>
  </div>`;
}

function sheetKey(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return '';
  if (sheet.kind === 'servings') return `servings:${sheet.foodId}`;
  if (sheet.kind === 'custom') return 'custom';
  if (sheet.kind === 'entry') return `entry:${sheet.entryId}`;
  return `food:${sheet.foodId ?? 'new'}`;
}

function sheetTitle(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return '';
  if (sheet.kind === 'servings') return state.foods.find((food) => food.id === sheet.foodId)?.name ?? 'Serving';
  if (sheet.kind === 'custom') return 'Custom grams';
  if (sheet.kind === 'entry') {
    const entry = state.entries.find((item) => item.id === sheet.entryId);
    return entry?.food_name ?? 'Entry';
  }
  return sheet.foodId ? 'Edit food' : 'New food';
}

function sheetSubtitle(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return '';
  if (sheet.kind === 'servings') {
    const food = state.foods.find((item) => item.id === sheet.foodId);
    if (!food) return '';
    return `${food.serving_label} · ${formatGrams(food.protein_per_serving)} g protein`;
  }
  if (sheet.kind === 'custom') return 'A one-off amount, not saved as a food.';
  if (sheet.kind === 'entry') {
    const entry = state.entries.find((item) => item.id === sheet.entryId);
    if (!entry) return '';
    if (sheet.mode === 'custom') return 'Custom grams';
    return `${formatGrams(perServing(entry, state))} g protein per serving`;
  }
  return 'Shown on the quick-add list when it is active.';
}

function sheetBody(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return '';
  const preview = `<p class="preview" data-bind="sheet-preview">${esc(sheetPreview(state))}</p>`;
  const error = `<p class="error" data-bind="sheet-error">${esc(sheet.error ?? '')}</p>`;
  const submit = `<button type="submit" class="primary" data-bind="sheet-submit">${esc(sheetSubmitLabel(state))}</button>`;
  if (sheet.kind === 'servings' || (sheet.kind === 'entry' && sheet.mode === 'food')) {
    const servings = sheet.kind === 'servings' ? sheet.servings : sheet.servings;
    return `<form data-form="${sheet.kind === 'servings' ? 'servings' : 'entry'}">
      ${presets(servings)}
      <label class="stack"><span>Servings</span><span class="field"><input data-sheet-field="servings" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${esc(servings)}" /></span></label>
      ${preview}
      ${noteField(sheet.note)}
      ${error}
      ${submit}
    </form>`;
  }
  if (sheet.kind === 'custom' || (sheet.kind === 'entry' && sheet.mode === 'custom')) {
    const name = sheet.name;
    const grams = sheet.kind === 'custom' ? sheet.grams : sheet.grams;
    return `<form data-form="${sheet.kind === 'custom' ? 'custom' : 'entry'}">
      <label class="stack"><span>Name</span><span class="field"><input data-sheet-field="name" maxlength="60" autocomplete="off" placeholder="Snack" value="${esc(name)}" /></span></label>
      <label class="stack"><span>Protein grams</span><span class="field"><input data-sheet-field="grams" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${esc(grams)}" /><span class="suffix">g</span></span></label>
      ${preview}
      ${noteField(sheet.note)}
      ${error}
      ${submit}
    </form>`;
  }
  if (sheet.kind !== 'food') return '';
  return `<form data-form="food">
    <label class="stack"><span>Name</span><span class="field"><input data-sheet-field="name" maxlength="60" autocomplete="off" required value="${esc(sheet.name)}" /></span></label>
    <label class="stack"><span>Serving label</span><span class="field"><input data-sheet-field="servingLabel" maxlength="40" autocomplete="off" placeholder="1 cup" value="${esc(sheet.servingLabel)}" /></span></label>
    <label class="stack"><span>Protein per serving</span><span class="field"><input data-sheet-field="protein" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${esc(sheet.protein)}" /><span class="suffix">g</span></span></label>
    ${preview}
    ${error}
    ${submit}
    ${sheet.foodId ? `<button type="button" class="danger-btn" data-action="ask-delete-food" data-id="${esc(sheet.foodId)}">Delete food</button>` : ''}
  </form>`;
}

function presets(current: string): string {
  return `<div class="presets" role="group" aria-label="Servings">${['0.5', '1', '1.5', '2', '3']
    .map(
      (value) =>
        `<button type="button" data-action="preset-servings" data-value="${value}" aria-pressed="${current === value ? 'true' : 'false'}">${value}</button>`,
    )
    .join('')}</div>`;
}

function noteField(note: string): string {
  return `<label class="stack"><span>Note</span><span class="field"><input data-sheet-field="note" maxlength="140" autocomplete="off" placeholder="Optional" value="${esc(note)}" /></span></label>`;
}

function confirmMarkup(state: AppState): string {
  const confirm = state.confirm;
  if (!confirm) return '';
  if (confirm.kind === 'import') {
    const foods = confirm.backup.foods.length;
    const entries = confirm.backup.entries.length;
    return `<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title">
      <h2 id="dialog-title">Replace everything on this device?</h2>
      <p>This backup has ${foods} ${foods === 1 ? 'food' : 'foods'} and ${entries} ${entries === 1 ? 'entry' : 'entries'}. The log on this device will be overwritten.</p>
      <div class="btn-row">
        <button type="button" class="secondary" data-action="cancel-confirm" data-autofocus>Cancel</button>
        <button type="button" class="danger-btn" data-action="confirm-import">Replace</button>
      </div>
    </div>`;
  }
  return `<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title">
    <h2 id="dialog-title">Delete ${esc(confirm.name)}?</h2>
    <p>Past log entries stay, with the name they were saved under.</p>
    <div class="btn-row">
      <button type="button" class="secondary" data-action="cancel-confirm" data-autofocus>Cancel</button>
      <button type="button" class="danger-btn" data-action="confirm-delete-food">Delete</button>
    </div>
  </div>`;
}

function toastMarkup(state: AppState): string {
  const toast = state.toast;
  if (!toast) return '';
  const undo = toast.kind === 'info' ? '' : '<button type="button" data-action="undo">Undo</button>';
  return `<div class="toast" role="status"><p>${esc(toast.message)}</p>${undo}</div>`;
}
