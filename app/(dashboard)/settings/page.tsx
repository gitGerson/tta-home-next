import { Suspense } from "react";
import { forbidden, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getUserPermissions } from "@/lib/access";
import { getAllowedSettingsTabs } from "@/modules/rbac/navigation";
import { SettingsClient } from "./SettingsClient";

async function SettingsGuard() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const permissions = await getUserPermissions(session.userId);
  const allowedTabs = getAllowedSettingsTabs(permissions);
  if (allowedTabs.length === 0) {
    forbidden();
  }

  return <SettingsClient allowedTabs={allowedTabs} />;
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsGuard />
    </Suspense>
  );
}
