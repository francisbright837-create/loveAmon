(function () {
  function track(feature) {
    const token = localStorage.getItem("token");
    if (!token) return;
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ feature })
    }).catch(() => {});
  }
  document.addEventListener("click", e => {
    const el = e.target.closest("[onclick]");
    if (!el) return;
    const m = el.getAttribute("onclick").match(/showTab\('(\w+)'\)|(openWorld|openMap|openCamera)\(/);
    if (m) track(m[1] || m[2].slice(4).toLowerCase());
  }, true);
  track("app_open");
})();
