import { ArrowDown } from "lucide-react";
import type { ReactNode } from "react";

export function Scroller({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <div className="message-scroller" data-sp-auto-scroll="">
      <div className="message-scroller-viewport [scrollbar-gutter:stable_both-edges]">
        <div
          className={`message-scroller-content ${className}`}
          data-messages=""
        >
          {children}
        </div>
      </div>
      <button
        type="button"
        className="message-scroller-button btn btn-icon btn-sm rounded-full"
        aria-label="Scroll to latest"
      >
        <ArrowDown />
      </button>
    </div>
  );
}

export function Item({
  anchor,
  children,
}: {
  anchor?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="message-scroller-item"
      data-sp-anchor={anchor ? "" : undefined}
    >
      {children}
    </div>
  );
}
