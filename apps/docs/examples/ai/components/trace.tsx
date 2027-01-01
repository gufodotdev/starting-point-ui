import { ArrowUpRight, ChevronRight, Globe, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

export function Thinking() {
  return (
    <div className="trace">
      <div className="trace-line trace-line-running">
        <span className="trace-title">Thinking</span>
      </div>
    </div>
  );
}

export function Thought({
  id,
  title,
  icon = <Sparkles />,
  children,
}: {
  id: string;
  title: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="trace-item">
      <button type="button" id={id} className="trace-line">
        <span className="trace-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="trace-title">{title}</span>
        <span className="trace-icon trace-chevron" aria-hidden="true">
          <ChevronRight />
        </span>
      </button>
      <div className="collapsible" data-sp-toggle={`#${id}`}>
        <div className="trace-content">{children}</div>
      </div>
    </div>
  );
}

export function Sources({ id, links }: { id: string; links: string[] }) {
  return (
    <div className="trace">
      <Thought id={id} title={`Used ${links.length} articles`} icon={<Globe />}>
        <div className="trace">
          {links.map((link) => (
            <a key={link} href="#" className="trace-line">
              <span className="trace-title">{link}</span>
              <span className="trace-icon" aria-hidden="true">
                <ArrowUpRight />
              </span>
            </a>
          ))}
        </div>
      </Thought>
    </div>
  );
}
