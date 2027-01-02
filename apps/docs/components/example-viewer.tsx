"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Copy, Fullscreen, Monitor, Smartphone, Tablet } from "lucide-react";

const TABLET_WIDTH = 768;
const MOBILE_WIDTH = 375;
const DEFAULT_HEIGHT = 930;

type Page = { slug: string; name: string; height?: number };

function label(style: string) {
  return style.charAt(0).toUpperCase() + style.slice(1);
}

export function ExampleViewer({
  category,
  style,
  page,
  open,
  id,
  heading,
  code,
  html,
}: {
  category: string;
  style: string;
  page: Page;
  open?: string;
  id: string;
  heading: string;
  code: string;
  html: string;
}) {
  const { resolvedTheme } = useTheme();
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef(resolvedTheme);
  const [view, setView] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);

  const previewUrl = `/frame/examples/${category}/${style}/${page.slug}${open ? `?open=${open}` : ""}`;

  const reveal = (frame: HTMLIFrameElement) => {
    frame.contentDocument?.documentElement.classList.toggle("dark", themeRef.current === "dark");
    frame.style.opacity = "1";
  };

  useEffect(() => {
    themeRef.current = resolvedTheme;
    for (const frame of panelRef.current?.querySelectorAll("iframe") ?? []) {
      const loaded = frame.contentWindow?.location.pathname.startsWith("/frame/");
      if (loaded && frame.contentDocument?.readyState === "complete") reveal(frame);
    }
  }, [resolvedTheme]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const change = (event: Event) => {
      const { view: nextView } = (event as CustomEvent<{ tab: HTMLElement }>).detail.tab.dataset;
      if (nextView) setView(nextView as "preview" | "code");
    };
    root.addEventListener("sp-change", change);
    return () => root.removeEventListener("sp-change", change);
  }, []);

  const resize = (size: string) => {
    if (groupRef.current) window.sp?.resizable(groupRef.current)?.resize(0, size);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const height = page.height ?? DEFAULT_HEIGHT;

  return (
    <div ref={rootRef} className="example-viewer @container">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="tab-list h-8 rounded-md" aria-label="View">
          {(["preview", "code"] as const).map((item) => (
            <button
              key={item}
              type="button"
              data-view={item}
              className={`tab px-3 ${view === item ? "active" : ""}`}
            >
              {label(item)}
            </button>
          ))}
        </div>

        <div className="separator separator-vertical mx-1 hidden h-4 self-center @min-[640px]:block" />
        <h2
          id={id}
          className="order-first w-full scroll-mt-24 text-sm font-medium text-foreground @min-[640px]:order-none @min-[640px]:w-auto @min-[640px]:min-w-0 @min-[640px]:flex-1 @min-[640px]:truncate"
        >
          <a href={`#${id}`} className="underline-offset-2 hover:underline">
            {heading}
          </a>
        </h2>

        <div className="btn-group ms-auto" role="group" aria-label="Preview options">
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in new tab"
            aria-label="Open preview in a new tab"
            className="btn btn-outline btn-sm btn-icon"
          >
            <Fullscreen />
          </a>
          <button type="button" title="Desktop" className="btn btn-outline btn-sm btn-icon" onClick={() => resize("100%")}>
            <Monitor />
          </button>
          <button
            type="button"
            title="Tablet"
            className="btn btn-outline btn-sm btn-icon hidden @min-[768px]:inline-flex"
            onClick={() => resize(`${TABLET_WIDTH}px`)}
          >
            <Tablet />
          </button>
          <button
            type="button"
            title="Mobile"
            className="btn btn-outline btn-sm btn-icon hidden @min-[520px]:inline-flex"
            onClick={() => resize(`${MOBILE_WIDTH}px`)}
          >
            <Smartphone />
          </button>
          <button type="button" title="Copy HTML" aria-label="Copy HTML" className="btn btn-outline btn-sm btn-icon" onClick={copy}>
            {copied ? <Check /> : <Copy />}
          </button>
        </div>
      </div>

      <div hidden={view !== "preview"} className="relative md:-mr-3">
        <div className="absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[16px_16px] md:right-3" />
        <div ref={groupRef} className="resizable relative">
          <div
            ref={panelRef}
            className="resizable-panel relative overflow-clip rounded-xl border bg-background"
            style={{ flex: "100 1 0px", height }}
            data-sp-size="100"
            data-sp-min={`${MOBILE_WIDTH}px`}
          >
            <iframe
              src={previewUrl}
              title={`${page.name} page, ${style} layout`}
              loading="lazy"
              className="absolute inset-0 size-full border-0 bg-background opacity-0 transition-opacity duration-200"
              onLoad={(event) => reveal(event.currentTarget)}
            />
          </div>
          <div
            className="resizable-handle hidden w-3 bg-transparent after:top-1/2 after:right-0 after:left-auto after:h-8 after:w-1.5 after:-translate-x-px after:-translate-y-1/2 after:rounded-full after:bg-border after:transition-all after:hover:h-10 md:block"
            aria-label="Resize preview"
          />
          <div className="resizable-panel" style={{ flex: "0 1 0px" }} data-sp-size="0" />
        </div>
      </div>

      <div hidden={view !== "code"} className="rounded-xl border bg-code p-1 text-sm/[1.75]">
        <div className="overflow-hidden rounded-lg border bg-background">
          <pre className="scrollbar-thin overflow-auto px-4 py-3.5" style={{ height: height - 10 }}>
            <code data-theme="light dark" dangerouslySetInnerHTML={{ __html: html }} />
          </pre>
        </div>
      </div>
    </div>
  );
}
