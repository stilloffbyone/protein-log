import { sheetField, type AppState, type Screen, type Toast, type TrendRange } from './app-state.ts';
import { backupFilename, buildBackup, entriesToCsv, parseBackup } from './domain/backup.ts';
import { dailyTarget, moveFood, parsePositive, roundTo } from './domain/calc.ts';
import { addDays, dateKeyFromDate, isDateKey } from './domain/dates.ts';
import { entryFromCustom, entryFromFood, withServings } from './domain/entries.ts';
import { createId } from './domain/ids.ts';
import { DEFAULT_RATIO, DEFAULT_WEIGHT_LB } from './domain/seed.ts';
import { META_ID, SETTINGS_ID, type Food, type LogEntry } from './domain/types.ts';
import { createDatabase } from './data/db.ts';
import { deliverFile } from './share.ts';
import { foodsScreen } from './ui/foods.ts';
import { esc } from './ui/html.ts';
import { overlayMarkup } from './ui/overlay.ts';
import { settingsScreen } from './ui/settings.ts';
import { perServing, sheetPreview, sheetSubmitLabel } from './ui/sheet.ts';
import { tabsMarkup, topbarMarkup } from './ui/shell.ts';
import { todayScreen } from './ui/today.ts';
import { trendsScreen } from './ui/trends.ts';

const db = createDatabase();

const state: AppState = {
  booting: true,
  fatal: null,
  screen: 'today',
  dateKey: dateKeyFromDate(new Date()),
  trendRange: 7,
  trendFocus: null,
  foods: [],
  entries: [],
  settings: { id: SETTINGS_ID, target_weight_lb: DEFAULT_WEIGHT_LB, protein_ratio: DEFAULT_RATIO },
  meta: { id: META_ID, installed_at: new Date().toISOString(), last_export_at: null },
  sheet: null,
  toast: null,
  confirm: null,
  settingsWeight: String(DEFAULT_WEIGHT_LB),
  settingsRatio: String(DEFAULT_RATIO),
  settingsError: null,
};

let overlayHistory = false;
let ignoreHistory = false;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let settingsQueue: Promise<void> = Promise.resolve();
let lastScreen: Screen | 'boot' = 'boot';

export function startApp(): void {
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('hashchange', () => {
    if (ignoreHistory) return;
    state.sheet = null;
    state.confirm = null;
    overlayHistory = false;
    applyHash();
    render();
  });
  window.addEventListener('popstate', () => {
    if (ignoreHistory) return;
    if (!state.sheet && !state.confirm) return;
    state.sheet = null;
    state.confirm = null;
    overlayHistory = false;
    render();
  });
  applyHash();
  render();
  void boot();
}

async function boot(): Promise<void> {
  try {
    const loaded = await db.load();
    state.foods = loaded.foods;
    state.entries = loaded.entries;
    state.settings = loaded.settings;
    state.meta = loaded.meta;
    state.settingsWeight = String(loaded.settings.target_weight_lb);
    state.settingsRatio = String(loaded.settings.protein_ratio);
    state.booting = false;
    applyHash();
    writeHash();
    render();
  } catch (error) {
    console.error(error);
    state.booting = false;
    state.fatal = 'This browser blocked local storage, so the log cannot be saved on this device.';
    render();
  }
}

function onClick(event: MouseEvent): void {
  const element = event.target;
  if (!(element instanceof Element)) return;
  const control = element.closest<HTMLElement>('[data-action]');
  if (!control || control.hasAttribute('disabled')) return;
  if (state.booting || state.fatal) return;
  const action = control.dataset.action ?? '';
  const id = control.dataset.id ?? '';
  void run(action, id, control).catch((error: unknown) => {
    console.error(error);
    showToast({ kind: 'info', message: 'Could not save that change.' });
    render();
  });
}

async function run(action: string, id: string, control: HTMLElement): Promise<void> {
  if (action === 'nav') {
    const screen = control.dataset.screen;
    if (screen === 'today' || screen === 'trends' || screen === 'foods' || screen === 'settings') {
      if (state.sheet || state.confirm) closeOverlays();
      state.screen = screen;
      writeHash();
      render();
    }
    return;
  }
  if (action === 'prev-day') return shiftDay(-1);
  if (action === 'next-day') return shiftDay(1);
  if (action === 'jump-today') {
    state.dateKey = todayKey();
    writeHash();
    render();
    return;
  }
  if (action === 'add-one') return addOne(id);
  if (action === 'add-amount') return openServings(id);
  if (action === 'add-custom') {
    state.sheet = { kind: 'custom', name: '', grams: '', note: '', error: null };
    openOverlay();
    render();
    return;
  }
  if (action === 'preset-servings') {
    const value = control.dataset.value ?? '';
    const sheet = state.sheet;
    if (sheet && (sheet.kind === 'servings' || (sheet.kind === 'entry' && sheet.mode === 'food'))) {
      sheet.servings = value;
      sheet.error = null;
      render();
    }
    return;
  }
  if (action === 'preset-ratio') return setRatio(control.dataset.value ?? '');
  if (action === 'edit-entry') return openEntry(id);
  if (action === 'delete-entry') return deleteEntry(id);
  if (action === 'undo') return undo();
  if (action === 'close-overlay') {
    closeOverlays();
    render();
    return;
  }
  if (action === 'dismiss-overlay' || action === 'cancel-confirm') {
    if (state.confirm && state.sheet && action !== 'dismiss-overlay') {
      state.confirm = null;
      render();
      return;
    }
    if (action === 'dismiss-overlay' && state.confirm && state.sheet) {
      state.confirm = null;
      render();
      return;
    }
    closeOverlays();
    render();
    return;
  }
  if (action === 'trend-range') {
    const value = Number(control.dataset.value);
    if (value === 7 || value === 30 || value === 90) setRange(value);
    return;
  }
  if (action === 'focus-day') {
    state.trendFocus = control.dataset.date ?? state.trendFocus;
    render();
    return;
  }
  if (action === 'new-food') {
    state.sheet = { kind: 'food', foodId: null, name: '', servingLabel: '', protein: '', error: null };
    openOverlay();
    render();
    return;
  }
  if (action === 'edit-food') return openFood(id);
  if (action === 'toggle-food') return toggleFood(id);
  if (action === 'food-up') return reorder(id, -1);
  if (action === 'food-down') return reorder(id, 1);
  if (action === 'ask-delete-food') return askDeleteFood(id);
  if (action === 'confirm-delete-food') return confirmDeleteFood();
  if (action === 'confirm-import') return confirmImport();
  if (action === 'export-json') return exportFile('json');
  if (action === 'export-csv') return exportFile('csv');
  if (action === 'import-json') {
    document.querySelector<HTMLInputElement>('#import-file')?.click();
  }
}

function onInput(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || state.booting) return;
  const field = target.dataset.sheetField;
  if (field && state.sheet) {
    sheetField(state.sheet, field, target.value);
    state.sheet.error = null;
    syncSheetDom();
    return;
  }
  if (target.dataset.field === 'weight') {
    state.settingsWeight = target.value;
    queueSettingsSave();
    return;
  }
  if (target.dataset.field === 'ratio') {
    state.settingsRatio = target.value;
    syncRatioPressed();
    queueSettingsSave();
  }
}

function onChange(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || state.booting) return;
  if (target.dataset.field === 'date') {
    const today = todayKey();
    if (!isDateKey(target.value) || target.value > today) {
      target.value = state.dateKey;
      return;
    }
    state.dateKey = target.value;
    writeHash();
    render();
    return;
  }
  const file = target.id === 'import-file' ? target.files?.[0] : undefined;
  if (file) {
    target.value = '';
    void importFile(file);
  }
}

function onSubmit(event: SubmitEvent): void {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  const kind = form.dataset.form;
  const task =
    kind === 'servings' ? saveServings() : kind === 'custom' ? saveCustom() : kind === 'entry' ? saveEntry() : kind === 'food' ? saveFood() : null;
  if (task) {
    void task.catch((error: unknown) => {
      console.error(error);
      showToast({ kind: 'info', message: 'Could not save that change.' });
      render();
    });
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && (state.sheet || state.confirm)) {
    closeOverlays();
    render();
  }
}

async function addOne(foodId: string): Promise<void> {
  const food = state.foods.find((item) => item.id === foodId);
  if (!food?.active) return;
  const entry = entryFromFood(food, 1, '', state.dateKey, new Date());
  await db.putEntry(entry);
  state.entries = [...state.entries, entry];
  showToast({ kind: 'add', message: `Added ${food.name} · ${formatToastGrams(entry.protein_g)}`, entry });
  render();
}

function openServings(foodId: string): void {
  const food = state.foods.find((item) => item.id === foodId);
  if (!food) return;
  state.sheet = { kind: 'servings', foodId, servings: '1', note: '', error: null };
  openOverlay();
  render();
}

async function saveServings(): Promise<void> {
  const sheet = state.sheet;
  if (sheet?.kind !== 'servings') return;
  const food = state.foods.find((item) => item.id === sheet.foodId);
  const servings = parsePositive(sheet.servings);
  const note = cleanNote(sheet.note);
  if (!food) return showSheetError('That food is no longer available.');
  if (servings === null || servings > 100) return showSheetError('Enter servings greater than 0, up to 100.');
  if (note === null) return showSheetError('Keep the note under 140 characters.');
  const entry = entryFromFood(food, servings, note, state.dateKey, new Date());
  await db.putEntry(entry);
  state.entries = [...state.entries, entry];
  closeOverlays();
  showToast({ kind: 'add', message: `Added ${food.name} · ${formatToastGrams(entry.protein_g)}`, entry });
  render();
}

async function saveCustom(): Promise<void> {
  const sheet = state.sheet;
  if (sheet?.kind !== 'custom') return;
  const grams = parsePositive(sheet.grams);
  const note = cleanNote(sheet.note);
  const name = sheet.name.trim();
  if (name.length > 60) return showSheetError('Keep the name under 60 characters.');
  if (grams === null || grams > 2000) return showSheetError('Enter protein grams greater than 0, up to 2,000.');
  if (note === null) return showSheetError('Keep the note under 140 characters.');
  const entry = entryFromCustom(name, grams, note, state.dateKey, new Date());
  await db.putEntry(entry);
  state.entries = [...state.entries, entry];
  closeOverlays();
  showToast({ kind: 'add', message: `Added ${entry.food_name} · ${formatToastGrams(entry.protein_g)}`, entry });
  render();
}

function openEntry(id: string): void {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry) return;
  state.sheet = {
    kind: 'entry',
    entryId: entry.id,
    mode: entry.food_id ? 'food' : 'custom',
    name: entry.food_name,
    servings: trimNumber(entry.servings),
    grams: trimNumber(entry.protein_g),
    note: entry.note,
    error: null,
  };
  openOverlay();
  render();
}

async function saveEntry(): Promise<void> {
  const sheet = state.sheet;
  if (sheet?.kind !== 'entry') return;
  const entry = state.entries.find((item) => item.id === sheet.entryId);
  if (!entry) return showSheetError('That entry is no longer in the log.');
  const note = cleanNote(sheet.note);
  if (note === null) return showSheetError('Keep the note under 140 characters.');
  let next: LogEntry;
  if (sheet.mode === 'custom') {
    const grams = parsePositive(sheet.grams);
    const name = sheet.name.trim();
    if (!name || name.length > 60) return showSheetError('Enter a name under 60 characters.');
    if (grams === null || grams > 2000) return showSheetError('Enter protein grams greater than 0, up to 2,000.');
    next = { ...entry, food_name: name, protein_g: roundTo(grams, 4), servings: 1, note };
  } else {
    const servings = parsePositive(sheet.servings);
    if (servings === null || servings > 100) return showSheetError('Enter servings greater than 0, up to 100.');
    next = withServings(entry, servings, perServing(entry, state), note);
  }
  await db.putEntry(next);
  state.entries = state.entries.map((item) => (item.id === next.id ? next : item));
  closeOverlays();
  showToast({ kind: 'info', message: 'Entry updated.' });
  render();
}

async function deleteEntry(id: string): Promise<void> {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry) return;
  await db.deleteEntry(id);
  state.entries = state.entries.filter((item) => item.id !== id);
  if (state.sheet?.kind === 'entry' && state.sheet.entryId === id) closeOverlays();
  showToast({ kind: 'delete', message: `Removed ${entry.food_name}`, entry });
  render();
}

async function undo(): Promise<void> {
  const toast = state.toast;
  state.toast = null;
  if (toastTimer) clearTimeout(toastTimer);
  if (!toast || toast.kind === 'info') {
    render();
    return;
  }
  if (toast.kind === 'add') {
    await db.deleteEntry(toast.entry.id);
    state.entries = state.entries.filter((item) => item.id !== toast.entry.id);
  } else {
    await db.putEntry(toast.entry);
    state.entries = [...state.entries.filter((item) => item.id !== toast.entry.id), toast.entry];
  }
  render();
}

function openFood(id: string): void {
  const food = state.foods.find((item) => item.id === id);
  if (!food) return;
  state.sheet = {
    kind: 'food',
    foodId: food.id,
    name: food.name,
    servingLabel: food.serving_label,
    protein: trimNumber(food.protein_per_serving),
    error: null,
  };
  openOverlay();
  render();
}

async function saveFood(): Promise<void> {
  const sheet = state.sheet;
  if (sheet?.kind !== 'food') return;
  const name = sheet.name.trim();
  const protein = parsePositive(sheet.protein);
  const serving = sheet.servingLabel.trim();
  if (!name || name.length > 60) return showSheetError('Enter a name under 60 characters.');
  if (serving.length > 40) return showSheetError('Keep the serving label under 40 characters.');
  if (protein === null || protein > 500) return showSheetError('Enter protein per serving, up to 500 g.');
  const servingLabel = serving || '1 serving';
  if (sheet.foodId) {
    const existing = state.foods.find((item) => item.id === sheet.foodId);
    if (!existing) return;
    const next: Food = {
      ...existing,
      name,
      serving_label: servingLabel,
      protein_per_serving: roundTo(protein, 2),
    };
    await db.putFood(next);
    state.foods = state.foods.map((item) => (item.id === next.id ? next : item));
  } else {
    const next: Food = {
      id: createId(),
      name,
      serving_label: servingLabel,
      protein_per_serving: roundTo(protein, 2),
      active: true,
      sort_order: Math.max(-1, ...state.foods.map((item) => item.sort_order)) + 1,
    };
    await db.putFood(next);
    state.foods = [...state.foods, next];
  }
  closeOverlays();
  showToast({ kind: 'info', message: sheet.foodId ? 'Food saved.' : `Added ${name}.` });
  render();
}

async function toggleFood(id: string): Promise<void> {
  const food = state.foods.find((item) => item.id === id);
  if (!food) return;
  const next = { ...food, active: !food.active };
  await db.putFood(next);
  state.foods = state.foods.map((item) => (item.id === id ? next : item));
  render();
}

async function reorder(id: string, direction: -1 | 1): Promise<void> {
  const next = moveFood(state.foods, id, direction);
  if (next === state.foods) return;
  await db.putFoods(next);
  state.foods = next;
  render();
}

function askDeleteFood(id: string): void {
  const food = state.foods.find((item) => item.id === id);
  if (!food) return;
  state.confirm = { kind: 'delete-food', foodId: food.id, name: food.name };
  openOverlay();
  render();
}

async function confirmDeleteFood(): Promise<void> {
  const confirm = state.confirm;
  if (confirm?.kind !== 'delete-food') return;
  await db.deleteFood(confirm.foodId);
  state.foods = state.foods.filter((item) => item.id !== confirm.foodId);
  closeOverlays();
  showToast({ kind: 'info', message: `Deleted ${confirm.name}. Past entries were kept.` });
  render();
}

async function exportFile(kind: 'json' | 'csv'): Promise<void> {
  const filename = backupFilename(todayKey(), kind);
  const blob =
    kind === 'json'
      ? new Blob([JSON.stringify(buildBackup(state.settings, state.foods, state.entries, new Date()), null, 2)], {
          type: 'application/json',
        })
      : new Blob([entriesToCsv(state.entries)], { type: 'text/csv' });
  try {
    await deliverFile(filename, blob);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    showToast({ kind: 'info', message: 'Could not export the file.' });
    render();
    return;
  }
  const at = new Date().toISOString();
  await db.markExported(at);
  state.meta = { ...state.meta, last_export_at: at };
  showToast({ kind: 'info', message: kind === 'json' ? 'JSON backup ready.' : 'CSV backup ready.' });
  render();
}

async function importFile(file: File): Promise<void> {
  let text = '';
  try {
    text = await file.text();
  } catch {
    showToast({ kind: 'info', message: 'Could not read that file.' });
    render();
    return;
  }
  const parsed = parseBackup(text);
  if (!parsed.ok) {
    showToast({ kind: 'info', message: parsed.error });
    render();
    return;
  }
  state.confirm = { kind: 'import', backup: parsed.backup };
  openOverlay();
  render();
}

async function confirmImport(): Promise<void> {
  const confirm = state.confirm;
  if (confirm?.kind !== 'import') return;
  await db.replaceAll(confirm.backup);
  const loaded = await db.load();
  state.foods = loaded.foods;
  state.entries = loaded.entries;
  state.settings = loaded.settings;
  state.meta = loaded.meta;
  state.settingsWeight = String(loaded.settings.target_weight_lb);
  state.settingsRatio = String(loaded.settings.protein_ratio);
  state.settingsError = null;
  await closeOverlays();
  state.screen = 'today';
  state.dateKey = todayKey();
  showToast({
    kind: 'info',
    message: `Restored ${confirm.backup.foods.length} foods and ${confirm.backup.entries.length} entries.`,
  });
  writeHash();
  render();
}

function setRatio(value: string): void {
  state.settingsRatio = value;
  const input = document.querySelector<HTMLInputElement>('[data-field="ratio"]');
  if (input) input.value = value;
  syncRatioPressed();
  queueSettingsSave();
}

function queueSettingsSave(): void {
  const weight = parsePositive(state.settingsWeight);
  const ratio = parsePositive(state.settingsRatio);
  if (weight === null || weight > 1000 || ratio === null || ratio > 5) {
    state.settingsError = 'Use a weight up to 1,000 lb and a ratio up to 5.';
    patchSettingsDom();
    return;
  }
  state.settingsError = null;
  state.settings = {
    id: SETTINGS_ID,
    target_weight_lb: roundTo(weight, 2),
    protein_ratio: roundTo(ratio, 3),
  };
  patchSettingsDom();
  settingsQueue = settingsQueue
    .then(async () => {
      const current = state.settings;
      await db.saveSettings(current);
      if (state.settings === current) {
        const target = dailyTarget(current.target_weight_lb, current.protein_ratio);
        document.querySelector('#main')?.setAttribute('data-saved-target', String(target));
      }
    })
    .catch((error: unknown) => {
      console.error(error);
      showToast({ kind: 'info', message: 'Could not save settings.' });
      render();
    });
}

function setRange(range: TrendRange): void {
  state.trendRange = range;
  writeHash();
  render();
}

function shiftDay(delta: number): void {
  const today = todayKey();
  const next = addDays(state.dateKey, delta);
  if (next > today) return;
  state.dateKey = next;
  writeHash();
  render();
}

function showSheetError(message: string): void {
  if (!state.sheet) return;
  state.sheet.error = message;
  render();
}

function showToast(toast: Toast): void {
  state.toast = toast;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (state.toast === toast) {
      state.toast = null;
      render();
    }
  }, 6000);
}

function openOverlay(): void {
  if (!overlayHistory) {
    history.pushState({ overlay: true }, '');
    overlayHistory = true;
  }
}

function closeOverlays(): Promise<void> {
  state.sheet = null;
  state.confirm = null;
  if (!overlayHistory) return Promise.resolve();
  overlayHistory = false;
  ignoreHistory = true;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('popstate', finish);
      window.setTimeout(() => {
        ignoreHistory = false;
      }, 0);
      resolve();
    };
    window.addEventListener('popstate', finish);
    history.back();
    window.setTimeout(finish, 300);
  });
}

function syncSheetDom(): void {
  const preview = document.querySelector('[data-bind="sheet-preview"]');
  if (preview) preview.textContent = sheetPreview(state);
  const submit = document.querySelector('[data-bind="sheet-submit"]');
  if (submit) submit.textContent = sheetSubmitLabel(state);
  const error = document.querySelector('[data-bind="sheet-error"]');
  if (error) error.textContent = '';
}

function patchSettingsDom(): void {
  const target = dailyTarget(state.settings.target_weight_lb, state.settings.protein_ratio);
  const number = document.querySelector('[data-bind="target-number"]');
  if (number) number.textContent = trimNumber(target);
  const formula = document.querySelector('[data-bind="formula"]');
  if (formula) {
    formula.textContent = `${trimNumber(state.settings.target_weight_lb)} lb × ${trimNumber(state.settings.protein_ratio)} g/lb`;
  }
  const error = document.querySelector('[data-bind="settings-error"]');
  if (error) error.textContent = state.settingsError ?? '';
  const goal = document.querySelector('[data-testid="goal-chip"]');
  if (goal) goal.textContent = `Goal ${trimNumber(target)} g`;
}

function syncRatioPressed(): void {
  document.querySelectorAll<HTMLElement>('[data-action="preset-ratio"]').forEach((button) => {
    const left = parsePositive(button.dataset.value ?? '');
    const right = parsePositive(state.settingsRatio);
    const pressed = left !== null && right !== null && Math.abs(left - right) < 0.0001;
    button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  });
}

function formatToastGrams(grams: number): string {
  return `${trimNumber(grams)} g`;
}

function trimNumber(value: number): string {
  return roundTo(value, 2).toFixed(2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function cleanNote(raw: string): string | null {
  const note = raw.trim();
  if (note.length > 140) return null;
  return note;
}

function todayKey(): string {
  return dateKeyFromDate(new Date());
}

function applyHash(): void {
  const parts = location.hash.replace(/^#/, '').split('/').filter(Boolean);
  const [head, arg] = parts;
  if (head === 'trends') {
    state.screen = 'trends';
    if (arg === '7' || arg === '30' || arg === '90') state.trendRange = Number(arg) as TrendRange;
    return;
  }
  if (head === 'foods') {
    state.screen = 'foods';
    return;
  }
  if (head === 'settings') {
    state.screen = 'settings';
    return;
  }
  state.screen = 'today';
  if (arg && isDateKey(arg)) {
    const today = todayKey();
    state.dateKey = arg > today ? today : arg;
  }
}

function writeHash(): void {
  let hash = `#/${state.screen}`;
  if (state.screen === 'today') hash += `/${state.dateKey}`;
  if (state.screen === 'trends') hash += `/${state.trendRange}`;
  if (location.hash !== hash) history.replaceState(history.state, '', hash);
}

function render(): void {
  const main = document.querySelector('#main');
  const topbar = document.querySelector('#topbar');
  const tabbar = document.querySelector('#tabbar');
  const overlay = document.querySelector('#overlay');
  if (!main || !topbar || !tabbar || !overlay) return;
  const keepScroll = !state.booting && lastScreen === state.screen;
  const scroll = main.scrollTop;
  main.innerHTML = screenMarkup();
  topbar.innerHTML = topbarMarkup(state);
  tabbar.innerHTML = tabsMarkup(state);
  overlay.innerHTML = overlayMarkup(state);
  main.scrollTop = keepScroll ? scroll : 0;
  lastScreen = state.booting ? 'boot' : state.screen;
  document.body.classList.toggle('modal-open', Boolean(state.sheet || state.confirm));
  const titles: Record<Screen, string> = {
    today: 'Today',
    trends: 'Trends',
    foods: 'Foods',
    settings: 'Settings',
  };
  document.title = state.booting || state.fatal ? 'Protein Log' : `${titles[state.screen]} · Protein Log`;
  overlay.querySelector<HTMLElement>('[data-autofocus]')?.focus();
}

function screenMarkup(): string {
  if (state.booting) return '<p class="boot">Loading your log…</p>';
  if (state.fatal) {
    return `<section class="screen"><h1 class="boot-title">Protein Log</h1><p class="empty">${esc(state.fatal)}</p></section>`;
  }
  if (state.screen === 'trends') return trendsScreen(state);
  if (state.screen === 'foods') return foodsScreen(state);
  if (state.screen === 'settings') return settingsScreen(state);
  return todayScreen(state);
}
