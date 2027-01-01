import { DocsHeader } from "@/components/docs-header";
import { DocsSidebar } from "@/components/docs-sidebar";

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="sidebar-container sidebar-inset not-dark:[--sidebar-accent:oklch(0.94_0_0)] not-dark:[--sidebar:var(--muted)]">
      <DocsSidebar />
      <main className="sidebar-page">
        <DocsHeader />
        {children}
      </main>
    </div>
  );
}
