/* Rivbend "Book now" button. Usage:
   <script src="https://YOUR-RIVBEND-ADDRESS/embed.js" data-business="your-link" async></script>
   Optional: data-label="Book now" data-color="#0a0a0a" data-side="left" */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || !script.dataset.business) return;
  var origin = new URL(script.src).origin;
  var url = origin + "/book/" + encodeURIComponent(script.dataset.business) + "?embed=1";
  var color = /^#[0-9a-f]{6}$/i.test(script.dataset.color || "") ? script.dataset.color : "#0a0a0a";
  var side = script.dataset.side === "left" ? "left" : "right";
  var rgb = [1, 3, 5].map(function (i) { return parseInt(color.slice(i, i + 2), 16); });
  var ink = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 150 ? "#111" : "#fff";

  function start() {
    // A shadow root keeps the website's styles and ours apart.
    var host = document.createElement("div");
    var root = host.attachShadow({ mode: "open" });
    var style = document.createElement("style");
    style.textContent =
      "button{font:600 16px/1.2 system-ui,sans-serif;cursor:pointer;border:0}" +
      ".open{position:fixed;bottom:20px;" + side + ":20px;z-index:2147483000;min-height:52px;padding:0 24px;border-radius:26px;background:" + color + ";color:" + ink + ";box-shadow:0 6px 20px rgba(0,0,0,.3)}" +
      "dialog{width:min(560px,100vw);height:min(820px,100dvh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;overflow:hidden;background:#fff}" +
      "dialog::backdrop{background:rgba(0,0,0,.55)}" +
      "iframe{width:100%;height:100%;border:0}" +
      ".close{position:absolute;top:8px;right:8px;width:44px;height:44px;border-radius:22px;background:#f5f5f5;color:#111;font-size:24px}" +
      "button:focus-visible{outline:3px solid #0a0a0a;outline-offset:2px}" +
      "@media(max-width:600px){dialog{width:100vw;height:100dvh;border-radius:0}}";
    var open = document.createElement("button");
    open.type = "button";
    open.className = "open";
    open.textContent = script.dataset.label || "Book now";
    var dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Book an appointment");
    var close = document.createElement("button");
    close.type = "button";
    close.className = "close";
    close.setAttribute("aria-label", "Close");
    close.textContent = "\u00d7";
    close.addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", function () { document.documentElement.style.overflow = ""; });
    open.addEventListener("click", function () {
      if (!dialog.querySelector("iframe")) {
        var frame = document.createElement("iframe");
        frame.src = url;
        frame.title = "Book an appointment";
        frame.allow = "payment";
        dialog.insertBefore(frame, close);
      }
      document.documentElement.style.overflow = "hidden";
      dialog.showModal();
    });
    dialog.append(close);
    root.append(style, open, dialog);
    document.body.append(host);
  }
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
