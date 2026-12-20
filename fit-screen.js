/* MOD VAULT screen fit.
   Phones normally get the phone layout from the CSS media queries, and those
   already follow screen size, rotation and Android "display size" (DPI) changes.
   Chrome's "Desktop site" mode on a phone ignores the viewport tag and lays the
   page out 980px wide, which shrinks everything. When that happens on a touch
   phone, this scales the page back to the real screen width, so the phone layout
   (matched in CSS through max-device-width) shows at a readable size. */
(function () {
  var root = document.documentElement;
  var applied = 0;

  function isTouch() {
    try {
      return (navigator.maxTouchPoints || 0) > 0 || window.matchMedia("(pointer: coarse)").matches;
    } catch (error) {
      return false;
    }
  }

  function fit() {
    var screenWidth = window.screen && window.screen.width ? window.screen.width : 0;
    var layoutWidth = window.innerWidth || root.clientWidth || 0;
    var desktopModeOnPhone = isTouch() && screenWidth > 0 && screenWidth <= 900 && layoutWidth >= screenWidth * 1.3;
    var zoom = desktopModeOnPhone ? Math.round((layoutWidth / screenWidth) * 1000) / 1000 : 0;
    if (zoom === applied) return;
    applied = zoom;
    if (zoom) {
      root.style.zoom = String(zoom);
      root.style.setProperty("--vw", (screenWidth / 100) + "px");
      root.classList.add("phone-desktop-mode");
    } else {
      root.style.removeProperty("zoom");
      root.style.removeProperty("--vw");
      root.classList.remove("phone-desktop-mode");
    }
  }

  fit();
  window.addEventListener("resize", fit);
  window.addEventListener("orientationchange", function () { setTimeout(fit, 150); });
})();
