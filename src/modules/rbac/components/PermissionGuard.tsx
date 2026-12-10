import { forbidden, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/access";

export async function PermissionGuard({
  anyOf,
  children,
}: {
  anyOf: readonly string[];
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const allowed = await hasAnyPermission(session.userId, [...anyOf]);
  if (!allowed) {
    forbidden();
  }

  return <>{children}</>;
}
