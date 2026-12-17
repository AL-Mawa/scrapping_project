import { redirect } from "next/navigation";

import { LeadMarketApp } from "@/components/storefront/leadmarket-app";
import { hasAdminPageSession } from "@/lib/server/admin-page-auth";
import { getAdminDemoCredentials } from "@/lib/server/admin-session";

export default async function WalletTopupsPage() {
  if (!(await hasAdminPageSession())) redirect("/admin/login");
  return <LeadMarketApp initialPage="admin-topups" demoAdminAccess={getAdminDemoCredentials()} />;
}
