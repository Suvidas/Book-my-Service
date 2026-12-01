import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { stores } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { PortalShell } from "./portal-shell";

export const metadata = { title: "Salon portal" };

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const user = await getSessionUser();
  if (!user) redirect("/portal/login");
  const cols = { id: stores.id, name: stores.name, isDemo: stores.isDemo, isActive: stores.isActive };
  const list =
    user.role === "owner"
      ? await db.select(cols).from(stores).orderBy(asc(stores.name))
      : await db.select(cols).from(stores).where(eq(stores.id, user.storeId!));
  return (
    <PortalShell user={user} stores={list}>
      {children}
    </PortalShell>
  );
}
