// Simulates a chat. The replies come from the <template data-reply> elements,
// so replace answer() with a request to your own backend.
{
  const chat = document.getElementById("chat");
  const messages = chat.querySelector("[data-messages]");
  const suggestions = chat.querySelector("[data-suggestions]");
  const form = chat.querySelector("[data-prompt-input]");
  const text = form.querySelector("textarea");
  const send = form.querySelector("[type=submit]");
  const stop = form.querySelector("[data-stop]");
  const picker = form.querySelector("[type=file]");
  const fileList = form.querySelector("[data-files]");

  let reply = null;
  let files = [];

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  const clone = (selector) =>
    chat.querySelector(`template${selector}`).content.cloneNode(true);

  const updateSend = () => {
    send.disabled = !text.value.trim();
  };

  const addMessage = (selector, { anchor = false } = {}) => {
    const item = document.createElement("div");
    item.className = "message-scroller-item";
    item.toggleAttribute("data-sp-anchor", anchor);
    item.append(clone(selector));
    messages.append(item);
    return item.querySelector(".message-content");
  };

  // Adds the words one at a time, the way a model sends them.
  const stream = async (message, blocks, current) => {
    for (const block of blocks) {
      const items = [...block.querySelectorAll("li")];
      const nodes = [];
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        nodes.push({
          node: walker.currentNode,
          words: walker.currentNode.data,
        });
      }
      for (const { node } of nodes) node.data = "";
      for (const item of items) item.hidden = true;
      message.append(block);

      for (const { node, words } of nodes) {
        const item = node.parentElement.closest("li");
        if (item && words.trim()) item.hidden = false;

        for (const word of words.match(/\s*\S+\s*|\s+/g) ?? []) {
          node.data += word;
          if (word.trim()) await wait(30);
          if (current.stopped) {
            for (const unread of items) if (unread.hidden) unread.remove();
            return;
          }
        }
      }
    }
  };

  const setBusy = (busy) => {
    messages.ariaBusy = String(busy);
    send.hidden = busy;
    if (!busy && document.activeElement === stop) text.focus();
    stop.hidden = !busy;
  };

  const answer = async (prompt) => {
    const current = { stopped: false };
    reply = current;
    setBusy(true);

    const message = addMessage("[data-agent]");
    for (let i = 0; i < 12 && !current.stopped; i++) await wait(100);
    message.querySelector(".trace").remove();

    if (!current.stopped) {
      const replies = [...chat.querySelectorAll("template[data-reply]")];
      const match =
        replies.find(({ dataset }) => dataset.reply === prompt) ??
        replies.at(-1);
      const blocks = [...match.content.cloneNode(true).children];
      await stream(message, blocks, current);
    }

    if (!message.children.length) {
      message.append("You stopped this reply.");
    } else if (chat.querySelector("template[data-actions]")) {
      message.append(clone("[data-actions]"));
    }

    if (reply !== current) return;
    reply = null;
    setBusy(false);
  };

  const showFiles = (next) => {
    files = next;
    const data = new DataTransfer();
    for (const file of files) data.items.add(file);
    picker.files = data.files;

    fileList.hidden = files.length === 0;
    fileList.replaceChildren(
      ...files.map((file) => {
        const attachment = clone("[data-file]");
        attachment.querySelector(".attachment-title").textContent = file.name;
        const remove = attachment.querySelector("button");
        remove.ariaLabel = `Remove ${file.name}`;
        remove.addEventListener("click", () => {
          showFiles(files.filter((other) => other !== file));
          text.focus();
        });
        return attachment;
      }),
    );
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const prompt = text.value.trim();
    if (!prompt || reply) return;

    suggestions.hidden = true;
    const message = addMessage("[data-user]", { anchor: true });
    message.querySelector(".bubble-content").textContent = prompt;

    if (picker) {
      for (const attachment of [...fileList.children]) {
        attachment.querySelector(".attachment-actions").remove();
        message.querySelector(".bubble").before(attachment);
      }
      showFiles([]);
    }

    text.value = "";
    updateSend();
    text.focus();
    answer(prompt);
  });

  stop.addEventListener("click", () => {
    reply.stopped = true;
    text.focus();
  });

  suggestions.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || reply) return;
    text.value = button.textContent.trim().replace(/\s+/g, " ");
    form.requestSubmit();
  });

  text.addEventListener("input", updateSend);
  text.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    // Enter also confirms a word in a Chinese or Japanese keyboard.
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    form.requestSubmit();
  });

  if (picker) {
    const attach = form.querySelector("[data-attach]");
    attach.addEventListener("click", () => picker.click());
    picker.addEventListener("change", () => {
      showFiles([...files, ...picker.files]);
    });
  }

  for (const button of chat.querySelectorAll("[data-new-chat]")) {
    button.addEventListener("click", () => {
      if (reply) reply.stopped = true;
      reply = null;
      setBusy(false);
      messages
        .querySelectorAll(".message-scroller-item")
        .forEach((item) => item.remove());
      suggestions.hidden = false;
      if (picker) showFiles([]);
      text.value = "";
      updateSend();
      text.focus();
      chat.dispatchEvent(new CustomEvent("chat-reset"));
    });
  }
}
