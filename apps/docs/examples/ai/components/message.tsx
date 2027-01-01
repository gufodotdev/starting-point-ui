import { Table2 } from "lucide-react";
import type { ReactNode } from "react";
import { MessageActions } from "./message-actions";

export function UserMessage({
  bubble = "bubble bubble-muted",
  file,
  children,
}: {
  bubble?: string;
  file?: { name: string; description: string };
  children?: ReactNode;
}) {
  return (
    <div className="message message-end">
      <div className="message-content">
        {file && (
          <div className="attachment attachment-sm w-52">
            <div className="attachment-media">
              <Table2 />
            </div>
            <div className="attachment-content">
              <span className="attachment-title">{file.name}</span>
              <span className="attachment-description">{file.description}</span>
            </div>
          </div>
        )}
        <div className={bubble}>
          <div
            className={`bubble-content${children ? "" : " whitespace-pre-wrap"}`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AgentMessage({
  actions,
  children,
}: {
  actions?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="message">
      <div className="message-content gap-4 leading-relaxed">
        {children}
        {actions && <MessageActions />}
      </div>
    </div>
  );
}
