import type { ReactNode } from "react";
import { linkClasses } from "../lib/classes";

export function AuthFooter({ children }: { children: ReactNode }) {
  return (
    <p className={`text-center text-sm text-muted-foreground ${linkClasses}`}>
      {children}
    </p>
  );
}
