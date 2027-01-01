"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SearchDialog } from "@/components/search-dialog";
import { docsNav } from "@/lib/navigation";
import { version } from "@/lib/version";

export function DocsSidebar() {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (ref.current) window.sp?.sidebar(ref.current)?.hide();
  }, [pathname]);

  useEffect(() => {
    const sidebar = ref.current;
    if (!sidebar) return;

    const showCurrentPage = () => {
      const link = sidebar.querySelector("[aria-current]");
      const list = link?.closest(".sidebar-content");
      if (!link || !list) return;
      const { top, bottom } = link.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      if (top < box.top || bottom > box.bottom) list.scrollTop += top - box.top - box.height / 2;
    };

    showCurrentPage();
    sidebar.addEventListener("sp-show", showCurrentPage);
    return () => sidebar.removeEventListener("sp-show", showCurrentPage);
  }, [pathname]);

  return (
    <aside ref={ref} className="sidebar" data-sp-toggle="#sidebar-trigger">
      <header className="sidebar-header">
        <Link href="/" className="sidebar-menu-button sidebar-menu-button-lg">
          <span className="brand-logo">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 16.5 16.5 6.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /><circle cx="17" cy="17" r="2.5" /></svg>
          </span>
          <span className="brand-name">Starting Point</span>
          <span className="ms-auto text-xs text-muted-foreground tabular-nums">v{version}</span>
        </Link>
        <SearchDialog variant="sidebar" />
      </header>
      <div className="sidebar-content">
        {docsNav.map((group) => (
          <div key={group.title} className="sidebar-group">
            <span className="sidebar-group-label">{group.title}</span>
            <div className="sidebar-group-content">
              <nav className="sidebar-menu" aria-label={group.title}>
                {group.items.map((item) => {
                  const external = item.href.startsWith("http");
                  return (
                    <div key={item.href} className="sidebar-menu-item">
                      <Link
                        href={item.href}
                        target={external ? "_blank" : undefined}
                        rel={external ? "noopener noreferrer" : undefined}
                        className={`sidebar-menu-button${pathname === item.href ? " active" : ""}`}
                        aria-current={pathname === item.href ? "page" : undefined}
                      >
                        <span>{item.title}</span>
                      </Link>
                    </div>
                  );
                })}
              </nav>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
