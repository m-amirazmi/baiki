import { useCallback, useMemo, useState } from "react";
import { ManagerPinModal, PageHeader, Skeleton, useMediaQuery, useOnlineStatus, useT } from "@baiki/ui";
import { canCheckout, cartQuantity, cartTotals } from "../lib/pos-cart";
import { cartErrorText } from "../lib/cart-error-text";
import { CartSheet } from "../components/pos/cart-sheet";
import { CatalogGrid } from "../components/pos/catalog-grid";
import { CatalogSearchBar, type CatalogFilter } from "../components/pos/catalog-search-bar";
import { CrossBranchStockDrawer } from "../components/pos/cross-branch-stock-drawer";
import { PosCartPanel } from "../components/pos/pos-cart-panel";
import { ReadyRepairsModal } from "../components/pos/ready-repairs-modal";
import { SaleReceiptView } from "../components/pos/sale-receipt-view";
import { SerialUnitPicker } from "../components/pos/serial-unit-picker";
import { OfflineNotice } from "../components/offline-notice";
import type { CatalogRow } from "../lib/db";
import { READY_PAGE_SIZE, useCatalog, useReadyRepairs, useReservations } from "../lib/pos-queries";
import { useDiscountApproval } from "../lib/use-discount-approval";
import { usePosCart } from "../lib/use-pos-cart";
import { usePosCheckout } from "../lib/use-pos-checkout";
import { usePosScan } from "../lib/use-pos-scan";
import { useShopSettings } from "../lib/queries";
import { useSession } from "../lib/session-context";
import { useTicketPreload } from "../lib/use-ticket-preload";

export function PosPage() {
  const { t } = useT();
  const online = useOnlineStatus();
  const wide = useMediaQuery("(min-width: 1280px)");
  const { terminal, staff } = useSession();
  const outletId = terminal.outlet.id;
  const catalog = useCatalog(outletId, online);
  const ready = useReadyRepairs(outletId);
  const shop = useShopSettings();
  const reservations = useReservations();
  const { cart, error, dispatch } = usePosCart();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>("ALL");
  const [readyOpen, setReadyOpen] = useState(false);
  const [serialItem, setSerialItem] = useState<CatalogRow | null>(null);
  const [stockItem, setStockItem] = useState<CatalogRow | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const approval = useDiscountApproval(
    useCallback((pin: string, approverName: string) => dispatch({ type: "APPROVE", pin, approverName }), [dispatch]),
  );
  const checkout = usePosCheckout({
    cart,
    dispatch,
    staffId: staff.id,
    cashierName: staff.name,
    outletId,
    outletName: terminal.outlet.name,
    onPinRejected: (lockedUntil) => {
      approval.setLockedUntil(lockedUntil);
      approval.setOpen(true);
    },
  });

  const items = useMemo(() => catalog.data?.items ?? [], [catalog.data]);
  const availableFor = useCallback(
    (item: CatalogRow): number | null => {
      if (!item.trackStock || item.quantity === null) return null;
      const inCart = cart.lines.reduce((n, l) => (l.lineType === "RETAIL" && l.itemId === item.id ? n + l.quantity : n), 0);
      return item.quantity - (reservations.qtyByItem.get(item.id) ?? 0) - inCart;
    },
    [cart.lines, reservations],
  );
  // Remaining cap for quantity edits on an existing line (its own quantity is not "used up").
  const lineAvailable = useCallback(
    (key: string): number | null => {
      const line = cart.lines.find((l) => l.key === key);
      const item = line && line.lineType === "RETAIL" ? items.find((i) => i.id === line.itemId) : undefined;
      if (!line || !item || !item.trackStock || item.quantity === null) return null;
      return item.quantity - (reservations.qtyByItem.get(item.id) ?? 0);
    },
    [cart.lines, items, reservations],
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (filter === "ALL" || i.itemType === filter) &&
        (term === "" || [i.name, i.sku, i.barcode ?? ""].some((v) => v.toLowerCase().includes(term))),
    );
  }, [items, search, filter]);

  const addItem = useCallback(
    (item: CatalogRow) => {
      if (item.isSerialized) setSerialItem(item);
      else dispatch({ type: "ADD_ITEM", item, available: availableFor(item) });
    },
    [dispatch, availableFor],
  );
  const addUnit = useCallback(
    (item: CatalogRow, unit: { id: string; imeiOrSerial: string }) => {
      dispatch({ type: "ADD_UNIT", item, unit });
      setSerialItem(null);
    },
    [dispatch],
  );
  const excluded = useMemo(
    () => new Set([...reservations.ticketIds, ...cart.lines.flatMap((l) => (l.lineType === "REPAIR_TICKET" ? [l.repairTicketId] : []))]),
    [reservations.ticketIds, cart.lines],
  );
  useTicketPreload({ rows: ready.data?.rows, excludeIds: excluded, dispatch, onNotice: setScanNotice });
  const modalOpen = readyOpen || serialItem !== null || stockItem !== null || approval.open || cartOpen;
  usePosScan({
    enabled: !modalOpen,
    online,
    catalog: items,
    onItem: (item) => {
      setSearch("");
      setScanNotice(null);
      if (item.isSerialized && !online) setScanNotice(t("pos.serialOfflineDisabled"));
      else addItem(item);
    },
    onUnit: addUnit,
    onNotFound: (code) => setScanNotice(t("pos.scanNotFound", { code })),
  });

  if (checkout.submittedId && shop.data) {
    return <SaleReceiptView clientMutationId={checkout.submittedId} shop={shop.data} onNewSale={checkout.startNewSale} />;
  }

  const totals = cartTotals(cart);
  const cartError = error ? cartErrorText(error, t) : null;
  const panel = (
    <PosCartPanel
      cart={cart}
      online={online}
      canCheckout={canCheckout(cart, online, checkout.saving)}
      saving={checkout.saving}
      notice={checkout.notice ?? cartError}
      availableFor={lineAvailable}
      dispatch={dispatch}
      onApplyDiscount={(sen) => {
        dispatch({ type: "SET_DISCOUNT", sen });
        approval.setOpen(true);
      }}
      onCheckout={() => void checkout.submit()}
    />
  );
  const serialExcluded = new Set(cart.lines.flatMap((l) => (l.lineType === "RETAIL" && l.serializedUnitId ? [l.serializedUnitId] : [])));

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 pb-28 md:p-6 xl:pb-6">
      <PageHeader eyebrow={t("pos.eyebrow")} title={t("pos.title")} description={terminal.outlet.name} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <CatalogSearchBar
            search={search}
            onSearch={setSearch}
            filter={filter}
            onFilter={setFilter}
            readyCount={(ready.data?.rows ?? []).filter((r) => !excluded.has(r.id)).length}
            onOpenReady={() => setReadyOpen(true)}
          />
          {scanNotice ? (
            <p role="status" className="text-sm font-semibold text-destructive">
              {scanNotice}
            </p>
          ) : null}
          {catalog.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : catalog.error ? (
            <OfflineNotice>{t("pos.loadFailed")}</OfflineNotice>
          ) : (
            <CatalogGrid items={visible} online={online} availableFor={availableFor} onAdd={addItem} onShowStock={setStockItem} />
          )}
        </div>
        {wide ? <div className="sticky top-4">{panel}</div> : null}
      </div>
      {!wide ? (
        <CartSheet open={cartOpen} onOpenChange={setCartOpen} quantity={cartQuantity(cart)} totalSen={totals.totalSen} outletName={terminal.outlet.name}>
          {panel}
        </CartSheet>
      ) : null}
      <ReadyRepairsModal
        open={readyOpen}
        onOpenChange={setReadyOpen}
        rows={ready.data?.rows ?? []}
        excludeIds={excluded}
        truncated={(ready.data?.total ?? 0) > READY_PAGE_SIZE}
        onPick={(row) => dispatch({ type: "ADD_TICKET", ticket: row })}
      />
      <SerialUnitPicker item={serialItem} excludeIds={serialExcluded} onPick={addUnit} onClose={() => setSerialItem(null)} />
      <CrossBranchStockDrawer item={stockItem} onClose={() => setStockItem(null)} />
      <ManagerPinModal open={approval.open} onOpenChange={approval.setOpen} onSubmit={approval.verify} lockedUntil={approval.lockedUntil} />
    </div>
  );
}
