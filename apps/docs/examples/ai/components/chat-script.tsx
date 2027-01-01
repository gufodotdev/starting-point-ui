const base = `
    const chat = document.getElementById("chat");
    const messages = chat.querySelector("[data-messages]");
    const suggestions = chat.querySelector("[data-suggestions]");
    const form = chat.querySelector("[data-prompt-input]");
    const text = form.querySelector("textarea");
    const send = form.querySelector("[type=submit]");
    const stop = form.querySelector("[data-stop]");
    let reply;

    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const update = () => (send.disabled = !text.value.trim());

    const add = (name) => {
      const item = document.createElement("div");
      item.className = "message-scroller-item";
      item.toggleAttribute("data-sp-anchor", name === "user");
      item.append(chat.querySelector(\`template[data-\${name}]\`).content.cloneNode(true));
      messages.append(item);
      return item.querySelector(".message-content");
    };

    // Adds the words one at a time, the way a model sends them.
    const stream = async (message, blocks, current) => {
      for (const block of blocks) {
        const nodes = [];
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) nodes.push([walker.currentNode, walker.currentNode.data]);
        nodes.forEach(([node]) => (node.data = ""));
        const items = block.querySelectorAll("li");
        items.forEach((item) => (item.hidden = true));
        message.append(block);
        for (const [node, words] of nodes) {
          if (words.trim()) node.parentElement.closest("li")?.removeAttribute("hidden");
          for (const word of words.match(/\\s*\\S+\\s*|\\s+/g) ?? []) {
            node.data += word;
            if (word.trim()) await wait(30);
            if (current.stopped) return items.forEach((item) => item.hidden && item.remove());
          }
        }
      }
    };

    const answer = async (prompt) => {
      const current = (reply = { stopped: false });
      send.hidden = true;
      stop.hidden = false;
      const message = add("agent");
      messages.ariaBusy = "true";
      for (let i = 0; i < 12 && !current.stopped; i++) await wait(100);
      message.querySelector(".trace").remove();
      if (!current.stopped) {
        const replies = [...chat.querySelectorAll("template[data-reply]")];
        const match = replies.find((item) => item.dataset.reply === prompt) ?? replies.at(-1);
        await stream(message, [...match.content.cloneNode(true).children], current);
      }
      if (!message.children.length) message.append("You stopped this reply.");
%ACTIONS%      if (reply !== current) return;
      messages.ariaBusy = "false";
      send.hidden = false;
      if (document.activeElement === stop) text.focus();
      stop.hidden = true;
      reply = null;
    };

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const prompt = text.value.trim();
      if (!prompt || reply) return;
%SUBMIT%      suggestions.hidden = true;
      add("user").querySelector(".bubble-content").textContent = prompt;
%SENT%      text.value = "";
      update();
      text.focus();
      answer(prompt);
    });

    stop.addEventListener("click", () => {
      reply.stopped = true;
      text.focus();
    });

    suggestions.addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button || reply) return;
      text.value = button.textContent.trim();
      form.requestSubmit();
    });

    text.addEventListener("input", update);
    text.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      form.requestSubmit();
    });
`;

const actions = `
    chat.addEventListener("click", async (e) => {
      const button = e.target.closest(".message-footer button");
      if (!button) return;
      if (button.ariaPressed) {
        const pressed = button.ariaPressed === "true";
        for (const other of button.parentElement.querySelectorAll("[aria-pressed]")) other.ariaPressed = "false";
        button.ariaPressed = String(!pressed);
        return;
      }
      const parts = [...button.closest(".message-content").children].filter((part) => !part.matches(".trace, .message-footer"));
      try {
        await navigator.clipboard.writeText(parts.map((part) => (part.matches(".code-block") ? sp.codeBlock(part).text() : part.innerText)).join("\\n\\n"));
      } catch {
        return;
      }
      button.dataset.copied = "";
      button.ariaLabel = "Copied";
      clearTimeout(button.timer);
      button.timer = setTimeout(() => {
        delete button.dataset.copied;
        button.ariaLabel = "Copy";
      }, 2000);
    });
`;

const attach = `
    const picker = form.querySelector("[type=file]");
    const list = form.querySelector("[data-files]");

    let files = [];

    const show = (next) => {
      files = next;
      const data = new DataTransfer();
      files.forEach((file) => data.items.add(file));
      picker.files = data.files;
      list.hidden = !files.length;
      list.replaceChildren(...files.map((file) => {
        const chip = chat.querySelector("template[data-file]").content.cloneNode(true);
        const remove = chip.querySelector("button");
        chip.querySelector(".attachment-title").textContent = file.name;
        remove.ariaLabel = \`Remove \${file.name}\`;
        remove.addEventListener("click", () => {
          show(files.filter((other) => other !== file));
          text.focus();
        });
        return chip;
      }));
    };

    form.querySelector("[data-attach]").addEventListener("click", () => picker.click());
    picker.addEventListener("change", () => show([...files, ...picker.files]));
`;

const restart = `
    for (const button of chat.querySelectorAll("[data-new]")) {
      button.addEventListener("click", () => {
        if (reply) reply.stopped = true;
        reply = null;
        messages.querySelectorAll(".message-scroller-item").forEach((item) => item.remove());
        messages.ariaBusy = "false";
        send.hidden = false;
        stop.hidden = true;
        suggestions.hidden = false;
%RESTART%        text.value = "";
        update();
        text.focus();
      });
    }
`;

export function ChatScript({
  withActions,
  withFiles,
  withNew,
  onNew = "",
  extra = "",
}: {
  withActions?: boolean;
  withFiles?: boolean;
  withNew?: boolean;
  onNew?: string;
  extra?: string;
}) {
  const code = [
    base
      .replace(
        "%ACTIONS%",
        withActions
          ? `      else message.append(chat.querySelector("template[data-actions]").content.cloneNode(true));\n`
          : "",
      )
      .replace(
        "%SUBMIT%",
        withFiles ? `      const chips = [...list.children];\n` : "",
      )
      .replace(
        "%SENT%",
        withFiles
          ? `      for (const chip of chips) {
        chip.querySelector(".attachment-actions").remove();
        messages.lastElementChild.querySelector(".bubble").before(chip);
      }
      show([]);\n`
          : "",
      ),
    withActions && actions,
    withFiles && attach,
    withNew && restart.replace("%RESTART%", onNew),
    extra,
  ];
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `\n  {${code.filter(Boolean).join("")}  }\n`,
      }}
    />
  );
}
