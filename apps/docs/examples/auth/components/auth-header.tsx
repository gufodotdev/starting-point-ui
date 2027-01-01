import type { ReactNode } from "react";
import { Logo } from "@/examples/shared/components/logo";

export function AuthHeader({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col items-center gap-6 text-center">
      <a href="#" aria-label="Keystone">
        <Logo className="h-10" />
      </a>
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
    </div>
  );
}
