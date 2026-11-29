"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  BarChart3,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Repeat,
  Settings,
  Sparkles,
  Tag,
  Tags,
  Target,
  User,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session-provider";
import { CurrencyProvider } from "@/components/currency-provider";
import { DarkModeToggle } from "@/components/dark-mode-toggle";
import { KeyboardShortcuts } from "@/components/dashboard/keyboard-shortcuts";
import { NotificationCenter } from "@/components/dashboard/notification-center";
import { OnboardingWizard } from "@/components/dashboard/onboarding-wizard";
import { UserChip } from "@/components/dashboard/user-chip";
import { usePrefersReducedMotion } from "@/components/use-prefers-reduced-motion";
import { UserSettingsSync } from "@/components/user-settings-sync";

const CommandPalette = dynamic(
  () =>
    import("@/components/dashboard/command-palette").then(
      (m) => m.CommandPalette,
    ),
  { ssr: false, loading: () => null },
);

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Transactions", href: "/dashboard/transactions", icon: ArrowLeftRight },
  { label: "Accounts", href: "/dashboard/accounts", icon: Landmark },
  { label: "Recurring", href: "/dashboard/recurring", icon: Repeat },
  { label: "Categories", href: "/dashboard/categories", icon: Tags },
  { label: "Tags", href: "/dashboard/tags", icon: Tag },
  { label: "Budgets", href: "/dashboard/budgets", icon: PiggyBank },
  { label: "Goals", href: "/dashboard/goals", icon: Target },
  { label: "Reports", href: "/dashboard/reports", icon: BarChart3 },
  { label: "Insights", href: "/dashboard/insights", icon: Sparkles },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

const accountItem: NavItem = {
  label: "Account",
  href: "/dashboard/account",
  icon: User,
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href;
  return pathname.startsWith(href);
}

function NavLink({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-primary-light text-primary"
          : "text-text-secondary hover:bg-surface-subtle hover:text-text"
      }`}
    >
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      {item.label}
    </Link>
  );
}

function Branding({ compact = false }: { compact?: boolean }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-text">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
        <Wallet aria-hidden="true" className="h-4 w-4" />
      </span>
      <span className={compact ? "hidden truncate sm:inline" : "truncate"}>
        Finance Tracker
      </span>
    </p>
  );
}

function SidebarFooter() {
  const { signOut } = useSession();
  return (
    <div className="mt-auto flex flex-col gap-1 border-t border-border p-3">
      <NavLink item={accountItem} />
      <button
        type="button"
        onClick={() => void signOut()}
        className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-danger-subtle hover:text-danger"
      >
        <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
        Log out
      </button>
    </div>
  );
}

function MobileDrawer({ onClose }: { onClose: () => void }) {
  const reduced = usePrefersReducedMotion();
  const { signOut } = useSession();
  const transition = {
    duration: reduced ? 0 : 0.25,
    ease: [0.25, 0.1, 0.25, 1] as const,
  };

  return (
    <>
      <motion.div
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface lg:hidden"
        initial={{ x: "-100%" }}
        animate={{ x: 0 }}
        exit={{ x: "-100%" }}
        transition={transition}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Branding />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <nav aria-label="Sidebar" className="flex flex-col gap-1 p-3">
          {navItems.map((item) => (
            <NavLink key={item.href} item={item} onClick={onClose} />
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-border p-3">
          <NavLink item={accountItem} onClick={onClose} />
          <button
            type="button"
            onClick={() => void signOut().then(onClose)}
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-danger-subtle hover:text-danger"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Log out
          </button>
        </div>
      </motion.aside>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useSession();

  return (
    <CurrencyProvider userId={user?.id}>
      <UserSettingsSync />
      <div className="flex min-h-dvh w-full bg-background">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-text focus:shadow-lg"
        >
          Skip to content
        </a>
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface lg:flex">
          <div className="flex h-16 items-center border-b border-border px-5">
            <Branding />
          </div>
          <nav aria-label="Sidebar" className="mt-3 flex flex-col gap-1 px-3">
            {navItems.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </nav>
          <SidebarFooter />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/80 px-4 backdrop-blur-md sm:px-6">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text"
              >
                <Menu aria-hidden="true" className="h-4 w-4" />
              </button>
              <span className="min-w-0 lg:hidden">
                <Branding compact />
              </span>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-3 lg:ml-0">
              {user?.id && (
                <div className="hidden items-center gap-3 sm:flex">
                  <KeyboardShortcuts />
                  <CommandPalette />
                </div>
              )}
              <NotificationCenter />
              <UserChip />
              <DarkModeToggle />
            </div>
          </header>

          <AnimatePresence>
            {mobileOpen && <MobileDrawer onClose={() => setMobileOpen(false)} />}
          </AnimatePresence>

          {user?.id && <OnboardingWizard userId={user.id} />}

          <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col">
            {children}
          </main>
        </div>
      </div>
    </CurrencyProvider>
  );
}