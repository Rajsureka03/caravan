/**
 * UI switches (Dec 16, 2026). SHOW_FILTER_PILLS: the filter / suggestion pill rows under each page's search bar.
 * Off: the rows aren't rendered (no gap is left), but every filter keeps working: its state, URL parameters (?f=, ?free=,
 * ?saved=, …), intent routing and data filtering are unchanged, and typed queries still filter. Set to true to bring them back.
 * Self-contained pages (CommunityHub, CampusSocial) take the same switch as a `showFilterPills` prop.
 */
export const SHOW_FILTER_PILLS = false;
