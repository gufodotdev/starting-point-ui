"use client";

import { useEffect, useId, useRef } from "react";
import { Terminal } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import type { Commands, PackageManager } from "@/lib/commands";

const STORAGE_KEY = "sp-docs-package-manager";
const SYNC_EVENT = "sp-docs-package-manager";
const MANAGERS: PackageManager[] = ["pnpm", "npm", "yarn", "bun"];

export function CodeBlockCommand({ commands }: { commands: Commands }) {
  const id = useId().replace(/[^\w-]/g, "");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const select = (manager: string | null) => {
      const tab = list.querySelector<HTMLElement>(`[data-manager="${manager}"]`);
      if (!tab) return;
      const tabs = window.sp?.tabs(list);
      if (tabs) {
        tabs.select(tab);
        return;
      }
      for (const other of list.querySelectorAll<HTMLElement>(".tab")) {
        const active = other === tab;
        other.classList.toggle("active", active);
        document.querySelector(other.dataset.spToggle!)?.classList.toggle("active", active);
      }
    };

    try {
      select(localStorage.getItem(STORAGE_KEY));
    } catch {}

    const onChange = (event: Event) => {
      const manager = (event as CustomEvent<{ tab: HTMLElement }>).detail.tab.dataset.manager;
      if (!manager) return;
      try {
        localStorage.setItem(STORAGE_KEY, manager);
      } catch {}
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: manager }));
    };
    const onSync = (event: Event) => select((event as CustomEvent<string>).detail);

    list.addEventListener("sp-change", onChange);
    window.addEventListener(SYNC_EVENT, onSync);
    return () => {
      list.removeEventListener("sp-change", onChange);
      window.removeEventListener(SYNC_EVENT, onSync);
    };
  }, []);

  const activeCommand = () => {
    const manager = listRef.current?.querySelector<HTMLElement>(".tab.active")?.dataset.manager;
    return commands[(manager as PackageManager) ?? "pnpm"] ?? commands.pnpm;
  };

  return (
    <>
      <div className="tabs gap-0">
        <div className="flex items-center gap-2 border-b border-border/50 px-3 py-1 font-mono">
          <div className="flex size-4 items-center justify-center rounded-[1px] bg-foreground opacity-70">
            <Terminal className="size-3 text-code" />
          </div>
          <div ref={listRef} className="tab-list rounded-none bg-transparent p-0" aria-label="Package manager">
            {MANAGERS.map((manager) => (
              <button
                key={manager}
                type="button"
                data-manager={manager}
                data-sp-toggle={`#${id}-${manager}`}
                className={`tab h-7 flex-none pt-0.5 shadow-none [&.active]:border-input [&.active]:bg-background [&.active]:shadow-none dark:[&.active]:bg-background ${manager === "pnpm" ? "active" : ""}`}
              >
                {manager}
              </button>
            ))}
          </div>
        </div>
        <div className="scrollbar-none overflow-x-auto">
          {MANAGERS.map((manager) => (
            <div
              key={manager}
              id={`${id}-${manager}`}
              className={`tab-content px-4 py-3.5 text-sm ${manager === "pnpm" ? "active" : ""}`}
            >
              <pre>
                <code className="relative font-mono leading-none">{commands[manager]}</code>
              </pre>
            </div>
          ))}
        </div>
      </div>
      <CopyButton code={activeCommand} classes="btn btn-ghost btn-sm btn-icon absolute z-10 size-7 rounded-md [&_svg]:size-3.5" className="top-2 right-2 bg-transparent opacity-70 hover:opacity-100 focus-visible:opacity-100" />
    </>
  );
}
