"use client";

import { useEffect, useRef } from "react";
import { ChatCard, chatScript } from "@/examples/cards/chat";

// React doesn't run a script tag it renders in the browser, as when coming from another page.
export function LandingChat() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    new Function(chatScript)();
  }, []);

  return <ChatCard />;
}
