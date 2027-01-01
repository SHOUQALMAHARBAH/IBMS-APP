/*
 * THE FOUR PAGE TEMPLATES — owner decision 195 ruling 1.
 *
 * Every screen in this product is one of these four shapes. The boards they are measured against
 * are committed at `docs/design-system/templates/` and are working pages, not pictures:
 *
 *   Main.dc.html      → `ListPage`       a list, with or without a stage strip
 *   Record.dc.html    → `RecordPage`     one record's file, its records in tabs
 *   Dashboard.dc.html → `DashboardPage`  figures, with a hero and charts of different widths
 *   Settings.dc.html  → `SettingsPage`   related settings across tabs, master/detail where a
 *                                        list drives a form
 *
 * ⚠️ THESE ARE LAYOUTS, NOT SCREENS. None of them fetches, none knows a permission, and none
 * writes a word of Arabic — every label arrives as a prop, exactly as `Pipeline`, `Stepper`,
 * `PickList` and `SidePanel` already take theirs. A template that reached into the dictionary
 * would be deciding wording for sixty screens at once, which is the authorship rule
 * (decision 191) broken by a layout file.
 *
 * ⛔ AND THERE IS NO FIFTH. A screen that fits none of the four is a screen whose shape nobody
 * has decided — ask, rather than inventing a layout that the next reader has to learn.
 */
export { ListPage, type ListPageProps } from './ListPage';
export {
  RecordPage,
  type RecordFact,
  type RecordPageProps,
  type RecordTab,
} from './RecordPage';
export { DashboardPage, type DashboardPageProps } from './DashboardPage';
export {
  SettingsPage,
  SettingsMasterDetail,
  type SettingsPageProps,
  type SettingsTab,
} from './SettingsPage';

/*
 * The grids a screen composes its own body from. Exported because the LAYOUT of a dashboard's
 * charts is the screen's decision — `DashboardPage` guarantees the control row, the hero row and
 * the provenance, and the cards between them differ per dashboard.
 */
export {
  dashCardGrid,
  dashChartRow,
  dashControlRow,
  dashHalfRow,
  dashKpiRow,
  dashSupportGrid,
  settingsMasterDetail,
  tabPanel,
} from './templates.styles';
