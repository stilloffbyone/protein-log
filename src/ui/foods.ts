import type { AppState } from '../app-state.ts';
import { formatGrams, sortedFoods } from '../domain/calc.ts';
import { esc } from './html.ts';

export function foodsScreen(state: AppState): string {
  const foods = sortedFoods(state.foods);
  const rows = foods
    .map((food, index) => {
      const meta = `${food.serving_label} · ${formatGrams(food.protein_per_serving)} g${food.active ? '' : ' · Hidden'}`;
      return `<li class="food-row${food.active ? '' : ' is-inactive'}">
        <button type="button" class="reorder" data-action="food-up" data-id="${esc(food.id)}" aria-label="Move ${esc(food.name)} up"${index === 0 ? ' disabled' : ''}>↑</button>
        <button type="button" class="reorder" data-action="food-down" data-id="${esc(food.id)}" aria-label="Move ${esc(food.name)} down"${index === foods.length - 1 ? ' disabled' : ''}>↓</button>
        <button type="button" class="food-text" data-action="edit-food" data-id="${esc(food.id)}" aria-label="Edit ${esc(food.name)}">
          <span class="food-name">${esc(food.name)}</span>
          <span class="food-meta">${esc(meta)}</span>
        </button>
        <button type="button" class="switch" role="switch" aria-checked="${food.active ? 'true' : 'false'}" aria-label="${esc(food.name)} active" data-action="toggle-food" data-id="${esc(food.id)}"></button>
      </li>`;
    })
    .join('');

  return `<section class="screen" data-testid="screen-foods">
    <h2 class="section-title">Your foods</h2>
    <p class="fine">Tap a name to edit it. Hidden foods stay in the log but leave the quick-add list.</p>
    ${foods.length === 0 ? '<p class="empty">No foods yet. Add the ones you eat most.</p>' : `<ul class="food-list">${rows}</ul>`}
    <div class="sticky-action">
      <button type="button" class="primary" data-action="new-food">Add food</button>
    </div>
  </section>`;
}
