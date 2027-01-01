// The model menu, and the sidebar when a new chat starts.
{
  const chat = document.getElementById("chat");
  const sidebar = chat.querySelector(".sidebar");
  const models = document.getElementById("model-menu");

  chat.addEventListener("chat-reset", () => {
    sidebar.querySelector(".active")?.classList.remove("active");
    if (sidebar.matches(".show, .shown")) {
      const text = chat.querySelector("textarea");
      sidebar.addEventListener("sp-hidden", () => text.focus(), { once: true });
    }
    sp.sidebar(sidebar).hide();
  });

  models.addEventListener("click", (event) => {
    const item = event.target.closest(".dropdown-item");
    if (!item) return;
    const name = item.querySelector("[data-name]").textContent;
    chat.querySelector("[data-model]").textContent = name;
    sp.dropdown(models).hide();
  });
}
