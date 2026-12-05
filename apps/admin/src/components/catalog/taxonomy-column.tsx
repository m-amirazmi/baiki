import type { ReactNode } from "react";
import { Badge, Button, EmptyState, SelectableTile, useT } from "@baiki/ui";
import { PencilIcon, PlusIcon } from "lucide-react";
import { assetUrl } from "../../lib/format";

export interface TaxonomyRow {
  id: string;
  name: string;
  imageKey: string | null;
  isActive: boolean;
  subtitle?: ReactNode;
}

interface TaxonomyColumnProps {
  title: string;
  rows: readonly TaxonomyRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onAdd: () => void;
  /** Shown instead of the list when the parent level has no selection yet. */
  placeholder?: string;
}

export function TaxonomyColumn({ title, rows, selectedId, onSelect, onEdit, onAdd, placeholder }: TaxonomyColumnProps) {
  const { t } = useT();
  return (
    <section className="flex min-w-0 flex-col gap-3 border bg-card p-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider">{title}</h2>
        <Button type="button" variant="outline" size="icon" aria-label={t("form.add")} disabled={placeholder !== undefined} onClick={onAdd}>
          <PlusIcon />
        </Button>
      </header>
      {placeholder !== undefined ? (
        <EmptyState>{placeholder}</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>{t("tax.empty")}</EmptyState>
      ) : (
        <div role="radiogroup" aria-label={title} className="flex flex-col gap-2">
          {rows.map((row) => (
            <div key={row.id} className="flex items-stretch gap-2">
              <SelectableTile
                className="min-w-0 flex-1"
                title={row.name}
                imageSrc={assetUrl(row.imageKey)}
                selected={row.id === selectedId}
                onClick={() => onSelect(row.id)}
                subtitle={
                  <>
                    {row.subtitle}
                    {row.isActive ? null : <Badge variant="muted">{t("form.inactive")}</Badge>}
                  </>
                }
              />
              <Button type="button" variant="outline" size="icon" className="h-auto" aria-label={t("form.edit")} onClick={() => onEdit(row.id)}>
                <PencilIcon />
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
