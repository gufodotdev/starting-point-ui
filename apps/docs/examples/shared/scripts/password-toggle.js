{
  const form = document.currentScript.closest("form");
  for (const button of form.querySelectorAll("[data-password-toggle]")) {
    button.addEventListener("click", () => {
      const input = button.closest(".input-group").querySelector("input");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", show);
    });
  }
}
