import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

export function Alert({
  variant = "info",
  children,
}: {
  variant?: "info" | "destructive";
  children: ReactNode;
}) {
  const destructive = variant === "destructive";
  return (
    <div
      className={
        destructive
          ? "alert alert-destructive alert-tinted"
          : "alert alert-tinted"
      }
      role={destructive ? "alert" : undefined}
    >
      {destructive ? <CircleAlert /> : <CircleCheck />}
      <div className="alert-title">{children}</div>
    </div>
  );
}
