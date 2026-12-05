import { Button, useT } from "@baiki/ui";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

interface TablePagerProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function TablePager({ page, pageSize, total, onPageChange }: TablePagerProps) {
  const { t } = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <nav aria-label={t("form.pagination")} className="flex items-center justify-between gap-3">
      <Button type="button" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeftIcon />
        <span className="max-sm:sr-only">{t("common.previous")}</span>
      </Button>
      <span className="font-mono text-sm text-muted-foreground">{t("form.pageOf", { page, pages })}</span>
      <Button type="button" variant="outline" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
        <span className="max-sm:sr-only">{t("common.next")}</span>
        <ChevronRightIcon />
      </Button>
    </nav>
  );
}
