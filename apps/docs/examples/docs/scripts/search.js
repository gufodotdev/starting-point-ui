{
  const search = document.getElementById("search");
  document.addEventListener("keydown", (e) => {
    if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      sp.dialog(search).toggle();
    }
  });
  search.addEventListener("sp-select", (e) => {
    sp.dialog(search).hide();
    location.href = e.detail.item.dataset.href;
  });
}
