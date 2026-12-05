import type { CategoryTree, RepairStats } from "@baiki/shared";
import type { IntakeDraft } from "../../lib/intake-draft";

export interface StepProps {
  draft: IntakeDraft;
  onChange: (patch: Partial<IntakeDraft>) => void;
}

export interface TaxonomyStepProps extends StepProps {
  tree: CategoryTree[];
  /** This outlet's repair counts; undefined while loading or offline. */
  stats?: RepairStats;
}
