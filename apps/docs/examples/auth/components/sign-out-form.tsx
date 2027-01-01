import type { ReactNode } from "react";

export function SignOutForm({ children }: { children: ReactNode }) {
  return (
    <form
      className="text-center text-sm text-muted-foreground"
      action="/logout"
      method="post"
    >
      {children}{" "}
      <button
        type="submit"
        className="font-medium text-foreground underline-offset-4 hover:underline"
      >
        Sign out
      </button>
    </form>
  );
}
