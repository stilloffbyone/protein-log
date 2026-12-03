export const SETTINGS_ID = 'settings';
export const META_ID = 'meta';

export interface Food {
  id: string;
  name: string;
  serving_label: string;
  protein_per_serving: number;
  active: boolean;
  sort_order: number;
}

export interface LogEntry {
  id: string;
  /** ISO timestamp. The clock time is when it was logged; the calendar day is date_key. */
  logged_at: string;
  /** Local calendar day, YYYY-MM-DD. Stored so late evenings don't jump to the next UTC day. */
  date_key: string;
  food_id: string | null;
  /** Snapshot of the food name, or the custom name. Kept if the food is later renamed or deleted. */
  food_name: string;
  serving_label: string;
  servings: number;
  protein_g: number;
  note: string;
}

export interface Settings {
  id: typeof SETTINGS_ID;
  target_weight_lb: number;
  protein_ratio: number;
}

export interface Meta {
  id: typeof META_ID;
  installed_at: string;
  last_export_at: string | null;
}

export interface DayPoint {
  date: string;
  grams: number;
}

export interface Progress {
  total: number;
  target: number;
  remaining: number;
  surplus: number;
  percent: number;
  /** 0 to 1, capped, for the progress ring. */
  ring: number;
  met: boolean;
}

export interface LoadedData {
  foods: Food[];
  entries: LogEntry[];
  settings: Settings;
  meta: Meta;
}
