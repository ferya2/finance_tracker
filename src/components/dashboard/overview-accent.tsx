"use client";

import dynamic from "next/dynamic";
import { Coins } from "lucide-react";
import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/components/use-prefers-reduced-motion";

const CoinScene = dynamic(
  () => import("@/components/3d/coin-scene").then((m) => m.CoinScene),
  { ssr: false, loading: () => null },
);

/** Mount the 3D scene only after the browser is idle (keeps LCP clear). */
function useIdleMount() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const useIdle = typeof window.requestIdleCallback === "function";
    const trigger = () => setReady(true);
    const handle = useIdle
      ? window.requestIdleCallback(trigger, { timeout: 600 })
      : window.setTimeout(trigger, 80);

    return () => {
      if (handle === undefined) return;
      if (useIdle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, []);

  return ready;
}

/** Static fallback shown before the 3D mounts or with reduced motion. */
function StaticCoins() {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-2xl border border-border bg-gradient-to-br from-primary-light/70 via-surface to-accent/20 text-primary dark:from-primary-light dark:via-surface dark:to-accent/30">
      <Coins className="h-7 w-7" strokeWidth={1.5} />
    </div>
  );
}

/** Lazy 3D coin accent for the dashboard overview header. */
export function OverviewAccent({ className }: { className?: string }) {
  const reduced = usePrefersReducedMotion();
  const ready = useIdleMount();

  return (
    <div aria-hidden className={className}>
      {!reduced && ready ? (
        <CoinScene className="h-full w-full" />
      ) : (
        <StaticCoins />
      )}
    </div>
  );
}
