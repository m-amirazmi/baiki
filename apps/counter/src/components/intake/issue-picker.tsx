import type { IssueNode } from "@baiki/shared";
import { SelectableTile, useT } from "@baiki/ui";

interface IssuePickerProps {
  issues: IssueNode[];
  selectedIds: string[];
  onChange: (issueIds: string[]) => void;
}

/** Multi-select grid of the category's predefined repair issues. */
export function IssuePicker({ issues, selectedIds, onChange }: IssuePickerProps) {
  const { t } = useT();
  const toggle = (id: string) =>
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-bold uppercase tracking-wider">{t("intake.issuesLabel")}</legend>
      <div role="group" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {issues.map((issue) => (
          <SelectableTile
            key={issue.id}
            role="checkbox"
            title={issue.name}
            selected={selectedIds.includes(issue.id)}
            onClick={() => toggle(issue.id)}
          />
        ))}
      </div>
    </fieldset>
  );
}
