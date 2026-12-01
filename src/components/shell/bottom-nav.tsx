"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ChefHat, House, Plus, Settings, TrendingUp } from "lucide-react";
import { SPRING_SNAPPY, triggerHaptic } from "@/lib/motion";
import type { QuickActionType } from "./quick-action-dock";

export interface BottomNavProps {
  onOpenQuickActions: () => void;
  /** Kept for API compatibility; the bar no longer has its own search strip. */
  onDirectAction?: (action: QuickActionType) => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Today", href: "/", icon: House },
  { label: "Progress", href: "/trends", icon: TrendingUp },
  { label: "Recipes", href: "/recipes", icon: ChefHat },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** Mobile tab bar: four tabs in a pill, and a round + button beside it. */
export function BottomNav({ onOpenQuickActions }: BottomNavProps) {
  const pathname = usePathname() ?? "/";
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div
      style={{ viewTransitionName: "bottom-chrome" }}
      className="mobile-bottom-chrome fixed bottom-0 left-0 right-0 z-40 pointer-events-none lg:hidden"
    >
      <div className="flex items-center gap-3 max-w-2xl mx-auto pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <nav
          data-testid="bottom-nav"
          aria-label="Bottom Navigation"
          className="pointer-events-auto flex-1 h-[64px] rounded-full bg-surface-elevated border border-border px-1.5 flex items-center"
          style={{ boxShadow: "var(--shadow-flat-lg)" }}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => triggerHaptic(8)}
                aria-current={active ? "page" : undefined}
                className={`relative flex-1 min-w-0 h-[52px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? "bg-surface-sub text-foreground" : "text-muted-foreground"
                }`}
              >
                <Icon className={`w-[22px] h-[22px] ${active ? "stroke-[2.25]" : "stroke-[1.8]"}`} aria-hidden="true" />
                <span className={`text-[11px] leading-none whitespace-nowrap ${active ? "font-semibold" : "font-medium"}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
        <motion.button
          type="button"
          onClick={onOpenQuickActions}
          aria-label="Open quick actions"
          data-testid="fab-add"
          whileTap={{ scale: 0.92 }}
          transition={SPRING_SNAPPY}
          className="pointer-events-auto w-[64px] h-[64px] rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
          style={{ boxShadow: "0 10px 24px -8px color-mix(in srgb, var(--primary) 75%, transparent)" }}
        >
          <Plus className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
        </motion.button>
      </div>
    </div>
  );
}
