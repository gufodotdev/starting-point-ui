import type { ReactNode } from "react";
import { useStyle } from "@/examples/shared/lib/page";

export function Separator({ children }: { children: ReactNode }) {
  const layout = useStyle();
  return (
    <div className="field-separator my-0">
      <span
        className={`text-xs leading-5 uppercase${layout === "card" ? " sm:bg-card" : ""}`}
      >
        {children}
      </span>
    </div>
  );
}
