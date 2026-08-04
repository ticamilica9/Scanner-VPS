"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Home, Scan, Globe, Github, Search, History, Settings, Shield } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/scan", label: "Scanner", icon: Scan },
  { href: "/discover", label: "Discover", icon: Globe },
  { href: "/github-scan", label: "GitHub Scan", icon: Github },
  { href: "/env-crawl", label: "Env Crawler", icon: Search },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed left-0 top-0 h-screen w-64 border-r bg-card p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-8 px-2">
        <Shield className="w-6 h-6 text-primary" />
        <span className="font-bold text-lg">Scanner VPS</span>
      </div>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                isActive
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
