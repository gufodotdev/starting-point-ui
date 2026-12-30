import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  FileText,
  Globe,
  Plus,
  Sparkles,
  Square,
  Table2,
  ThumbsDown,
  ThumbsUp,
  X,
} from "./icons";

export function Logo({ className }: { className?: string }) {
  return (
    <svg
      className={className}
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
  );
}

export function Scroller({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <div className="message-scroller" data-sp-auto-scroll="">
      <div className="message-scroller-viewport [scrollbar-gutter:stable_both-edges]">
        <div className={`message-scroller-content ${className}`} data-messages="">
          {children}
        </div>
      </div>
      <button
        type="button"
        className="message-scroller-button btn btn-icon btn-sm rounded-full"
        aria-label="Scroll to latest"
      >
        <ArrowDown />
      </button>
    </div>
  );
}

export function Item({
  anchor,
  children,
}: {
  anchor?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="message-scroller-item"
      data-sp-anchor={anchor ? "" : undefined}
    >
      {children}
    </div>
  );
}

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
          <div className={`bubble-content${children ? "" : " whitespace-pre-wrap"}`}>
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

export function MessageActions() {
  return (
    <div className="message-footer -ms-2 -mt-1 px-0">
      <button
        type="button"
        className="group btn btn-ghost btn-icon btn-sm"
        aria-label="Copy"
      >
        <Copy className="group-data-copied:hidden" />
        <Check className="hidden group-data-copied:block" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm aria-pressed:[&>svg]:fill-current"
        aria-label="Good response"
        aria-pressed="false"
      >
        <ThumbsUp />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm aria-pressed:[&>svg]:fill-current"
        aria-label="Bad response"
        aria-pressed="false"
      >
        <ThumbsDown />
      </button>
    </div>
  );
}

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

export function Sources({
  id,
  links,
}: {
  id: string;
  links: string[];
}) {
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

export function Suggestions({
  className,
  greeting,
  items,
}: {
  className?: string;
  greeting?: boolean;
  items: string[];
}) {
  return (
    <div
      className={`flex flex-wrap gap-2${className ? ` ${className}` : ""}`}
      data-suggestions={greeting ? undefined : ""}
    >
      {items.map((item) => (
        <button
          key={item}
          type="button"
          className="btn btn-outline btn-sm"
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function PromptInput({
  id,
  placeholder,
  autoFocus,
  files,
}: {
  id: string;
  placeholder: string;
  autoFocus?: boolean;
  files?: boolean;
}) {
  return (
    <form className="w-full" data-prompt-input="">
      {files && (
        <input type="file" aria-label="Files" multiple hidden />
      )}
      <div className="input-group">
        {files && (
          <div
            className="input-group-addon input-group-addon-block-start flex-wrap"
            data-files=""
            hidden
          ></div>
        )}
        <textarea
          id={id}
          className="textarea scrollbar scrollbar-sm max-h-40 min-h-12 px-4 pt-3.5"
          name="message"
          aria-label="Message"
          placeholder={placeholder}
          rows={1}
          autoFocus={autoFocus}
        ></textarea>
        <div className="input-group-addon input-group-addon-block-end px-2.5 pb-2.5">
          {files && (
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm rounded-full"
              aria-label="Attach files"
              data-attach=""
            >
              <Plus />
            </button>
          )}
          <button
            type="submit"
            className="btn btn-icon btn-sm ms-auto rounded-full"
            aria-label="Send"
            disabled
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            className="btn btn-icon btn-sm ms-auto rounded-full"
            aria-label="Stop"
            data-stop=""
            hidden
          >
            <Square className="size-3 fill-current" />
          </button>
        </div>
      </div>
    </form>
  );
}

export function Templates({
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
