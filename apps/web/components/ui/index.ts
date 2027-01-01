/*
 * The WASEET 360 primitive set. Every screen composes from these rather than hand-rolling a card
 * or a button, so the whole system stays consistent (frontend directive §6) and a token change
 * lands everywhere at once.
 *
 * THE SECOND GROUP BELOW IS THE DESIGN BATCH'S OWN, and it exists because the approved reference
 * screens are made of five shapes this product otherwise hand-rolled with inline styles every
 * time: the summary row, the filter strip, the inset section, the note, and the log. Reach for
 * one of these before writing a `style={{ ... }}` that duplicates it — the inline-style count is a
 * ratcheting budget now (`scripts/measurements/inline-styles.py`) and it may only fall.
 */
export {
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
} from './Button';
export { ActionStatus } from './ActionStatus';
export { Badge, type BadgeTone } from './Badge';
export { Card, PageHeader } from './Card';
export { Ltr } from './Ltr';
export { EmptyState, ErrorState } from './EmptyState';
export { CodeInput } from './CodeInput';
export {
  DateEcho,
  Field,
  Hint,
  RequiredMark,
  Select,
  TextArea,
  TextInput,
} from './Field';
export { PhoneInput } from './PhoneInput';
/* Decision 172 #3 — the browser's «Please fill out this field» replaced by her own sentence. */
export { ActForm, type ActFormProps } from './ActForm';
export { Form, type FormProps } from './Form';
export { useClearFieldError, useFieldError } from './form-errors';
export { FigurePeriod } from './FigurePeriod';
export { ReportProvenance } from './ReportProvenance';
export { SelectedValueDescription } from './SelectedValueDescription';
export { Skeleton, SkeletonList } from './Skeleton';
export { Table, Td, Th, Tr } from './Table';
export { Tabs, type TabItem, type TabsProps } from './Tabs';
export { Toast, TOAST_DISMISS_MS } from './Toast';

/* --- the design-system batch (owner decision 183 ruling 5) -------------------------------- */
export { VISUALLY_HIDDEN } from './a11y.styles';
export {
  ConfirmButton,
  ConfirmDialog,
  type ConfirmDialogProps,
} from './ConfirmDialog';
export {
  DateField,
  DateInput,
  MonthInput,
  type DateFieldProps,
} from './DateField';
export { FormCell, FormGrid, FormSection, type FormSpan } from './FormGrid';
export {
  deltaPercent,
  KpiTile,
  sparkPaths,
  type KpiTileProps,
  type SparkPoint,
} from './KpiTile';
export {
  monthRange,
  PeriodPicker,
  type PeriodChoice,
  type PeriodPickerProps,
  type PeriodRange,
} from './PeriodPicker';
export {
  normalizeForSearch,
  PickList,
  type PickListProps,
  type PickOption,
} from './PickList';
/* «المسار» — owner decision 166 ruling 7's ONE piece. Message 65 built the strip; this is the rest. */
export {
  Pipeline,
  PIPELINE_ALL_OPEN,
  stripSteps,
  type PipelineLabels,
  type PipelinePanel,
  type PipelineProps,
  type PipelineRow,
  type PipelineStage,
} from './Pipeline';
export {
  SessionExpiryWarning,
  type SessionExpiryWarningProps,
} from './SessionExpiryWarning';
export { SidePanel, type SidePanelProps } from './SidePanel';
export { Spinner, type SpinnerProps } from './Spinner';
export {
  Stepper,
  type Step,
  type StepperProps,
  type StepState,
} from './Stepper';
export {
  sortByUrgency,
  WorkQueue,
  type QueueRow,
  type QueueTone,
  type WorkQueueProps,
} from './WorkQueue';

/* --- the design batch's composition layer ------------------------------------------------- */
export { AuthFrame } from './AuthFrame';
export { BRAND_NAME, BrandLockup, BrandMark } from './BrandMark';
export { BrandPitch } from './BrandPitch';
export { BarList, Ring, SegmentedBar, type ChartSlot } from './Figures';
export { Icon, IconBadge, IconLabel, type IconName } from './Icon';
export { IconField } from './IconField';
export {
  DetailPanel,
  DetailSection,
  FilterBar,
  KeyValue,
  Note,
  TimelineLog,
} from './Panels';
export { Tile, Tiles } from './Tiles';
export { OpenableCard } from './OpenableCard';
