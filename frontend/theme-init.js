// Runs before the page paints, so the right theme shows without a flash.
// Kept in its own file (not inline) so nginx can send a strict Content-Security-Policy.
const pal = new URLSearchParams(location.search).get("palette");
if (pal) document.documentElement.dataset.palette = pal;
document.documentElement.dataset.theme =
  localStorage.getItem("duly-theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
