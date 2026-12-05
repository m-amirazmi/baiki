import { Outlet } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AdminProvider } from "../lib/admin-context";
import { adminMeQuery } from "../lib/auth";
import { AdminShell } from "./admin-shell";

/** Signed-in frame. The route guard has already put `admin/me` in the cache. */
export function AdminLayout() {
  const { data: admin } = useSuspenseQuery(adminMeQuery());
  return (
    <AdminProvider value={admin}>
      <AdminShell>
        <Outlet />
      </AdminShell>
    </AdminProvider>
  );
}
