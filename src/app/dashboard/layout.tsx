import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/app-shell";
import { requireServerUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Dashboard — Finance Tracker",
  description: "Your personal finance dashboard, reports and budgets.",
};

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireServerUser();
  return <AppShell>{children}</AppShell>;
}
