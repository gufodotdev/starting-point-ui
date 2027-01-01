import { FileText, X } from "lucide-react";
import type { ReactNode } from "react";
import { AgentMessage, UserMessage } from "./message";
import { MessageActions } from "./message-actions";
import { Thinking } from "./trace";

export function ChatTemplates({
  bubble,
  files,
  actions,
  children,
}: {
  bubble?: string;
  files?: boolean;
  actions?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <template data-user="">
        <UserMessage bubble={bubble} />
      </template>
      <template data-agent="">
        <AgentMessage>
          <Thinking />
        </AgentMessage>
      </template>
      {actions && (
        <template data-actions="">
          <MessageActions />
        </template>
      )}
      {files && (
        <template data-file="">
          <div className="attachment attachment-sm">
            <div className="attachment-media">
              <FileText />
            </div>
            <div className="attachment-content">
              <span className="attachment-title">file</span>
            </div>
            <div className="attachment-actions">
              <button
                type="button"
                className="btn btn-ghost btn-xs btn-icon"
                aria-label="Remove file"
              >
                <X />
              </button>
            </div>
          </div>
        </template>
      )}
      {children}
      <template data-reply="">
        <p>
          This is a demo, so the reply is always the same. Send the message to
          your own backend and add the words here as they arrive.
        </p>
      </template>
    </>
  );
}
