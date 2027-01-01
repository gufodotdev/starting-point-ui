{
  const button = document.getElementById("copy-page");
  let timer;
  button.addEventListener("click", async () => {
    const parts = document.querySelectorAll(
      "article :is(h1, header > p, .typeset)",
    );
    try {
      await navigator.clipboard.writeText(
        [...parts].map((part) => part.innerText).join("\n\n"),
      );
    } catch {
      return;
    }
    button.dataset.copied = "";
    clearTimeout(timer);
    timer = setTimeout(() => delete button.dataset.copied, 2000);
  });
}
