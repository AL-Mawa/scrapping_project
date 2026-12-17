import "server-only";

import { cookies } from "next/headers";

import {
  AdminAuthConfigurationError,
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionToken,
} from "@/lib/server/admin-session";

export async function hasAdminPageSession() {
  try {
    const cookieStore = await cookies();
    return Boolean(await verifyAdminSessionToken(cookieStore.get(ADMIN_SESSION_COOKIE)?.value));
  } catch (error) {
    if (error instanceof AdminAuthConfigurationError) return false;
    throw error;
  }
}
