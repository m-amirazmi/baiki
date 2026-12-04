import type { CategoryTree } from "@baiki/shared";
import type { IntakeDraft } from "../../lib/intake-draft";

export interface StepProps {
  draft: IntakeDraft;
  onChange: (patch: Partial<IntakeDraft>) => void;
}

export interface TaxonomyStepProps extends StepProps {
  tree: CategoryTree[];
}
