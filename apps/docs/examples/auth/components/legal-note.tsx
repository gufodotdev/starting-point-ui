import type { ReactNode } from "react";
import { linkClasses } from "../lib/classes";

export function LegalNote({ children }: { children: ReactNode }) {
  return (
    <p
      className={`mt-6 max-w-86 text-center text-sm text-balance text-muted-foreground ${linkClasses}`}
    >
      {children}
    </p>
  );
}
