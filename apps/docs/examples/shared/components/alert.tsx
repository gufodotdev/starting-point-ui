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
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" />
        {destructive ? (
          <>
            <line x1="12" x2="12" y1="8" y2="12" />
            <line x1="12" x2="12.01" y1="16" y2="16" />
          </>
        ) : (
          <path d="m9 12 2 2 4-4" />
        )}
      </svg>
      <div className="alert-title">{children}</div>
    </div>
  );
}
