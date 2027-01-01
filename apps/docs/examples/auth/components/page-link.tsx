import type { ReactNode } from "react";
import { usePageHref } from "@/examples/shared/lib/page";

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
