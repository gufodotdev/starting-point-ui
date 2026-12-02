import type { ReactNode } from "react";
import { usePageHref, useStyle } from "../../shared/lib/page";

export const linkStyles =
  "[&_a]:font-medium [&_a]:text-foreground [&_a]:underline-offset-4 [&_a:hover]:underline";

export function AuthHeader({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col items-center gap-6 text-center">
      <a href="#" aria-label="Keystone">
        <svg
          className="h-10"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 36 40"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M0 15V31H5C5.52527 31 6.04541 31.1035 6.53076 31.3045C7.01599 31.5055 7.45703 31.8001 7.82837 32.1716C8.19983 32.543 8.49451 32.984 8.69556 33.4693C8.89648 33.9546 9 34.4747 9 35V40H21L36 25V9H31C30.4747 9 29.9546 8.89655 29.4692 8.69553C28.984 8.49451 28.543 8.19986 28.1716 7.82843C27.8002 7.457 27.5055 7.01602 27.3044 6.53073C27.1035 6.04544 27 5.5253 27 5V0H15L0 15ZM17 30H10V19L19 10H26V21L17 30Z"
          />
        </svg>
      </a>
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
    </div>
  );
}

export function PageLink({
  page,
  className,
  children,
}: {
  page: string;
  className?: string;
  children: ReactNode;
}) {
  const href = usePageHref();
  return (
    <a href={href(page)} className={className}>
      {children}
    </a>
  );
}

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

export function SocialButtons() {
  return (
    <div className="grid gap-3">
      <button type="button" className="btn btn-outline">
        <svg
          className="icon-start"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
        >
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
          />
        </svg>
        Continue with Google
      </button>
      <button type="button" className="btn btn-outline">
        <svg
          className="icon-start"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 23 23"
        >
          <path fill="#F25022" d="M1 1h10v10H1z" />
          <path fill="#7FBA00" d="M12 1h10v10H12z" />
          <path fill="#00A4EF" d="M1 12h10v10H1z" />
          <path fill="#FFB900" d="M12 12h10v10H12z" />
        </svg>
        Continue with Microsoft
      </button>
    </div>
  );
}

export function AuthFooter({ children }: { children: ReactNode }) {
  return (
    <p className={`text-center text-sm text-muted-foreground ${linkStyles}`}>
      {children}
    </p>
  );
}

export function LegalNote({ children }: { children: ReactNode }) {
  return (
    <p
      className={`mt-6 max-w-86 text-center text-sm text-balance text-muted-foreground ${linkStyles}`}
    >
      {children}
    </p>
  );
}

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
