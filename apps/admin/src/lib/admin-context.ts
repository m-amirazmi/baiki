import { createContext, useContext } from "react";
import type { AdminMeDto } from "@baiki/shared";

const AdminContext = createContext<AdminMeDto | null>(null);

export const AdminProvider = AdminContext.Provider;

export function useAdmin(): AdminMeDto {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error("useAdmin must be used inside the signed-in shell");
  return admin;
}
