import { Sparkles, SquarePen, Table2, X } from "lucide-react";
import { Script } from "@/examples/shared/components/script";
import { ChatTemplates } from "../../components/chat-templates";
import { AgentMessage, UserMessage } from "../../components/message";
import { PromptInput } from "../../components/prompt-input";
import { Item, Scroller } from "../../components/scroller";
import { Suggestions } from "../../components/suggestions";
import { Thought } from "../../components/trace";

export const title = "AI chat in a sheet";

const invoices = [
  ["INV-1048", "Lumen Studio", "Dec 18", "Paid", "$1,240.00"],
  ["INV-1047", "Harbor Coffee", "Dec 12", "Open", "$860.00"],
  ["INV-1046", "Northside Clinic", "Dec 9", "Paid", "$2,315.00"],
  ["INV-1045", "Birch & Co", "Nov 28", "Overdue", "$1,980.00"],
  ["INV-1044", "Field Notes Press", "Nov 24", "Paid", "$640.00"],
  ["INV-1043", "Oak Street Bikes", "Nov 19", "Overdue", "$1,450.00"],
  ["INV-1042", "Lumen Studio", "Nov 18", "Paid", "$1,240.00"],
  ["INV-1041", "Marlow Interiors", "Nov 11", "Overdue", "$850.00"],
];

const badgeClasses: Record<string, string> = {
  Paid: "badge badge-secondary",
  Open: "badge badge-outline",
  Overdue: "badge badge-destructive",
};

function InvoicesPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Invoices</h1>
          <p className="text-sm text-muted-foreground">
            Everything you sent in the last two months.
          </p>
        </div>
        <button type="button" id="ask-ai" className="btn btn-outline">
          <Sparkles className="icon-start" />
          Ask AI
        </button>
      </div>
      <div className="table-container rounded-lg border">
        <table className="table">
          <thead className="table-header">
            <tr className="table-row">
              <th scope="col" className="table-head ps-4">
                Invoice
              </th>
              <th scope="col" className="table-head">
                Customer
              </th>
              <th scope="col" className="table-head">
                Sent
              </th>
              <th scope="col" className="table-head">
                Status
              </th>
              <th scope="col" className="table-head pe-4 text-end">
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="table-body">
            {invoices.map(([number, customer, date, status, amount]) => (
              <tr className="table-row" key={number}>
                <td className="table-cell ps-4 font-medium">{number}</td>
                <td className="table-cell">{customer}</td>
                <td className="table-cell text-muted-foreground">{date}</td>
                <td className="table-cell">
                  <span className={badgeClasses[status]}>{status}</span>
                </td>
                <td className="table-cell pe-4 text-end tabular-nums">
                  {amount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export default function SheetChat() {
  return (
    <>
      <InvoicesPage />
      <dialog
        className="sheet"
        data-sp-toggle="#ask-ai"
        aria-labelledby="chat-title"
      >
        <div
          className="sheet-panel w-full max-w-none gap-0 sm:max-w-md"
          id="chat"
        >
          <div className="sheet-header flex-row items-center gap-1 border-b py-2.5">
            <h2 className="sheet-title me-auto" id="chat-title">
              Ask AI
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label="New chat"
              data-new-chat=""
            >
              <SquarePen />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label="Close"
              data-sp-dismiss=""
            >
              <X />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <Scroller className="gap-6 p-4">
              <Item anchor>
                <UserMessage>Which invoices are late?</UserMessage>
              </Item>
              <Item>
                <AgentMessage>
                  <div className="trace">
                    <Thought
                      id="looked-up"
                      title="Looked through 8 invoices"
                      icon={<Table2 />}
                    >
                      Three invoices are past their due date. The others are
                      paid or not due yet.
                    </Thought>
                  </div>
                  <p>
                    Three invoices are late, for{" "}
                    <strong className="font-medium">$4,280.00</strong> in total:
                  </p>
                  <ul className="flex list-disc flex-col gap-1.5 ps-5 [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4">
                    <li>
                      <a href="#">INV-1045</a> Birch &amp; Co, $1,980.00
                    </li>
                    <li>
                      <a href="#">INV-1043</a> Oak Street Bikes, $1,450.00
                    </li>
                    <li>
                      <a href="#">INV-1041</a> Marlow Interiors, $850.00
                    </li>
                  </ul>
                  <p>Marlow Interiors has waited the longest.</p>
                </AgentMessage>
              </Item>
            </Scroller>
          </div>
          <div className="flex shrink-0 flex-col gap-3 p-4 pt-2">
            <Suggestions items={["Write a reminder", "Who pays on time?"]} />
            <PromptInput
              autoFocus
              id="message"
              placeholder="Ask about your invoices"
            />
          </div>
          <ChatTemplates>
            <template data-reply="Write a reminder">
              <p>Here is a friendly one for Marlow Interiors:</p>
              <blockquote className="border-s-2 ps-4">
                Hi! Invoice INV-1041 for $850.00 was due last week. Could you
                take a look when you have a minute? If you already paid it, you
                can ignore this email.
              </blockquote>
              <p>I can write the same one for the other two.</p>
            </template>
            <template data-reply="Who pays on time?">
              <p>
                Lumen Studio paid both of its invoices on time. Northside Clinic
                and Field Notes Press also paid theirs before the due date.
              </p>
            </template>
          </ChatTemplates>
          <Script src="ai/scripts/chat.js" />
        </div>
      </dialog>
    </>
  );
}
