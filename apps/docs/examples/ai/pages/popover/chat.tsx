import {
  CreditCard,
  MessageCircle,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/examples/shared/components/logo";
import { Script } from "@/examples/shared/components/script";
import { ChatTemplates } from "../../components/chat-templates";
import { AgentMessage, UserMessage } from "../../components/message";
import { PromptInput } from "../../components/prompt-input";
import { Item, Scroller } from "../../components/scroller";
import { Suggestions } from "../../components/suggestions";
import { Sources } from "../../components/trace";

export const title = "AI support chat";

const topics = [
  {
    icon: <Package />,
    name: "Orders",
    text: "Change, cancel or find an order",
  },
  { icon: <Truck />, name: "Delivery", text: "Times, costs and tracking" },
  { icon: <RotateCcw />, name: "Returns", text: "Send something back" },
  {
    icon: <CreditCard />,
    name: "Payments",
    text: "Cards, receipts and refunds",
  },
  { icon: <Users />, name: "Account", text: "Email, password and team" },
  { icon: <ShieldCheck />, name: "Privacy", text: "How we handle your data" },
];

function HelpPage() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-4xl flex-col gap-10 px-6 py-16 md:py-24">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">
          How can we help?
        </h1>
        <div className="input-group">
          <input
            type="search"
            className="input"
            aria-label="Search help articles"
            placeholder="Search help articles"
          />
          <div className="input-group-addon">
            <Search />
          </div>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {topics.map(({ icon, name, text }) => (
          <a href="#" className="item item-outline" key={name}>
            <div className="item-media item-media-icon">{icon}</div>
            <div className="item-content">
              <div className="item-title">{name}</div>
              <p className="item-description">{text}</p>
            </div>
          </a>
        ))}
      </div>
    </main>
  );
}

export default function PopoverChat() {
  return (
    <>
      <HelpPage />
      <button
        type="button"
        id="support"
        className="group btn btn-icon fixed end-4 bottom-4 size-12 rounded-full shadow-lg md:end-6 md:bottom-6"
        aria-label="Chat with support"
      >
        <MessageCircle className="size-5 group-aria-expanded:hidden" />
        <X className="hidden size-5 group-aria-expanded:block" />
      </button>
      <div
        className="popover h-140 max-h-[calc(100svh-6.5rem)] w-96 max-w-[calc(100vw-2rem)] gap-0 overflow-clip rounded-2xl p-0 shadow-xl"
        id="chat"
        role="dialog"
        aria-labelledby="chat-title"
        data-sp-toggle="#support"
        data-sp-placement="top-end"
        data-sp-offset="12"
      >
        <div className="flex shrink-0 items-center gap-3 border-b p-4">
          <div className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Logo className="h-4" />
          </div>
          <div className="grid leading-tight">
            <h2 className="font-medium" id="chat-title">
              Keystone support
            </h2>
            <p className="text-xs text-muted-foreground">
              AI assistant, answers right away
            </p>
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <Scroller className="gap-5 p-4">
            <Item>
              <AgentMessage>
                <p>Hi! Ask me about orders, delivery or returns.</p>
              </AgentMessage>
            </Item>
            <Item anchor>
              <UserMessage bubble="bubble">
                Can I still return a jacket I bought in November? It's a bit too
                small.
              </UserMessage>
            </Item>
            <Item>
              <AgentMessage>
                <p>
                  Yes. You have <strong className="font-medium">60 days</strong>{" "}
                  from the day it arrived, and the return is free. The tags need
                  to be on it.
                </p>
                <Sources
                  id="sources-1"
                  links={["Returns and refunds", "Print a return label"]}
                />
              </AgentMessage>
            </Item>
          </Scroller>
        </div>
        <div className="flex shrink-0 flex-col gap-3 p-4 pt-2">
          <Suggestions items={["Start a return", "Talk to a person"]} />
          <PromptInput autoFocus id="message" placeholder="Write a message" />
        </div>
        <ChatTemplates bubble="bubble">
          <template data-reply="Start a return">
            <p>Let's do it. You need three things:</p>
            <ol className="flex list-decimal flex-col gap-1.5 ps-5">
              <li>Your order number, it starts with KS.</li>
              <li>The jacket with its tags on.</li>
              <li>A printer, or a phone to show the label at the desk.</li>
            </ol>
            <p>What is your order number?</p>
          </template>
          <template data-reply="Talk to a person">
            <p>
              Of course. Leave your email and what it is about, and someone from
              the team writes back within a day.
            </p>
          </template>
        </ChatTemplates>
        <Script src="ai/scripts/chat.js" />
      </div>
    </>
  );
}
