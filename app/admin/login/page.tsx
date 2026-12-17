import { redirect } from "next/navigation";

import { LeadMarketApp } from "@/components/storefront/leadmarket-app";
import { hasAdminPageSession } from "@/lib/server/admin-page-auth";
import { getAdminDemoCredentials } from "@/lib/server/admin-session";

export default async function AdminLoginPage() {
  if (await hasAdminPageSession()) redirect("/admin");
  return <LeadMarketApp initialPage="admin-login" demoAdminAccess={getAdminDemoCredentials()} />;
}
