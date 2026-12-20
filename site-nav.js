/* MOD VAULT shared header: the phone MENU button opens the main navigation
   below the header and closes on a link tap, a tap outside or Escape. */
(function () {
  function start() {
    var toggle = document.getElementById("navToggle");
    var nav = document.getElementById("mainNav");
    if (!toggle || !nav || toggle.dataset.ready) return;
    toggle.dataset.ready = "1";
    function setOpen(open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "CLOSE" : "MENU";
    }
    toggle.addEventListener("click", function (event) { event.stopPropagation(); setOpen(!nav.classList.contains("is-open")); });
    nav.addEventListener("click", function (event) { if (event.target.closest("a")) setOpen(false); });
    document.addEventListener("click", function (event) { if (nav.classList.contains("is-open") && !nav.contains(event.target)) setOpen(false); });
    document.addEventListener("keydown", function (event) { if (event.key === "Escape") setOpen(false); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
