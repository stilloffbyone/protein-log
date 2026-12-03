import type { AppState, Screen } from '../app-state.ts';
import { dailyTarget, formatGrams } from '../domain/calc.ts';
import { esc } from './html.ts';

const TABS: { id: Screen; label: string; icon: string }[] = [
  {
    id: 'today',
    label: 'Today',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.25" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 4.75a7.25 7.25 0 0 1 6.2 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  },
  {
    id: 'trends',
    label: 'Trends',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16V10M12 16V6M19 16v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  },
  {
    id: 'foods',
    label: 'Foods',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12M6 12h12M6 17h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="9" cy="8" r="2" fill="currentColor"/><circle cx="15" cy="16" r="2" fill="currentColor"/></svg>',
  },
];

export function topbarMarkup(state: AppState): string {
  const goal =
    state.booting || state.fatal
      ? ''
      : `<p class="goal" data-testid="goal-chip">Goal ${esc(formatGrams(dailyTarget(state.settings.target_weight_lb, state.settings.protein_ratio)))} g</p>`;
  return `<div class="brand"><span class="brand-mark" aria-hidden="true"></span>Protein</div>${goal}`;
}

export function tabsMarkup(state: AppState): string {
  if (state.booting || state.fatal) return '';
  return TABS.map(
    (tab) =>
      `<button type="button" class="tab" data-action="nav" data-screen="${tab.id}" aria-current="${state.screen === tab.id ? 'page' : 'false'}">${tab.icon}<span>${tab.label}</span></button>`,
  ).join('');
}
