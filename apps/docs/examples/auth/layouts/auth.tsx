import type { ReactNode } from "react";
import { useStyle } from "@/examples/shared/lib/page";

export const styles = ["simple", "card", "split"];

const image =
  "https://images.unsplash.com/photo-1513569771920-c9e1d31714af?q=80&auto=format&fit=crop";

function SplitImage() {
  return (
    <div className="hidden p-3 lg:block">
      <div className="relative size-full overflow-hidden rounded-2xl">
        <img
          src={`${image}&w=1600`}
          srcSet={[800, 1200, 1600, 2400, 3000]
            .map((width) => `${image}&w=${width} ${width}w`)
            .join(", ")}
          sizes="50vw"
          alt=""
          className="absolute inset-0 size-full object-cover object-top"
          loading="lazy"
          fetchPriority="low"
        />
        <div className="absolute inset-0 bg-linear-to-b from-transparent from-50% to-black/55"></div>
        <figure className="absolute inset-x-18 bottom-18 flex max-w-155 flex-col gap-9 text-white">
          <blockquote className="-indent-[0.42em] text-2xl/[1.3] tracking-tight text-balance 2xl:text-[2rem]/[1.3]">
            “Keystone gave us a sign-in flow our customers actually compliment.
            We shipped it in an afternoon.”
          </blockquote>
          <figcaption className="flex items-center gap-4">
            <span className="h-px w-6 bg-white/50"></span>
            <span className="flex items-baseline gap-2.5 text-sm">
              <span className="font-semibold">Theo Marchetti</span>
              <span className="text-neutral-300">Founder, Lumen Studio</span>
            </span>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

export function AuthPage({
  footer,
  children,
}: {
  footer?: ReactNode;
  children: ReactNode;
}) {
  const layout = useStyle();
  const center = footer ? "my-auto " : "";

  if (layout === "card") {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center p-6 sm:bg-radial-[70%_60%_at_50%_45%] sm:from-background sm:to-muted md:p-10 dark:bg-none">
        <div
          className={`${center}w-full max-w-86 sm:card sm:max-w-110 sm:[--card-spacing:--spacing(12)]`}
        >
          <div className="card-content grid gap-6">{children}</div>
        </div>
        {footer}
      </div>
    );
  }

  if (layout === "split") {
    return (
      <div className="grid min-h-svh lg:grid-cols-2">
        <div className="flex flex-col items-center justify-center p-6 md:p-10">
          <div className={`${center}flex w-full max-w-86 flex-col gap-6`}>
            {children}
          </div>
          {footer}
        </div>
        <SplitImage />
      </div>
    );
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center p-6 md:p-10">
      <div className={`${center}flex w-full max-w-86 flex-col gap-6`}>
        {children}
      </div>
      {footer}
    </div>
  );
}
