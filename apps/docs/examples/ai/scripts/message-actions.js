// The copy and rating buttons under a reply.
{
  const rate = (button) => {
    const pressed = button.ariaPressed === "true";
    const buttons = button.parentElement.querySelectorAll("[aria-pressed]");
    for (const other of buttons) other.ariaPressed = "false";
    button.ariaPressed = String(!pressed);
  };

  const timers = new WeakMap();

  const copy = async (button) => {
    const parts = [...button.closest(".message-content").children]
      .filter((part) => !part.matches(".trace, .message-footer"))
      .map((part) =>
        part.matches(".code-block")
          ? sp.codeBlock(part).text()
          : part.innerText);
    try {
      await navigator.clipboard.writeText(parts.join("\n\n"));
    } catch {
      return;
    }
    button.dataset.copied = "";
    button.ariaLabel = "Copied";
    clearTimeout(timers.get(button));
    const reset = () => {
      delete button.dataset.copied;
      button.ariaLabel = "Copy";
    };
    timers.set(button, setTimeout(reset, 2000));
  };

  document.addEventListener("click", (event) => {
    const button = event.target.closest(".message-footer button");
    if (!button) return;
    if (button.matches("[data-copy]")) copy(button);
    if (button.matches("[aria-pressed]")) rate(button);
  });
}
