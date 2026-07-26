// Marketing site analytics — tracks page views and [data-track] clicks
(function () {
  var BUFFER_SIZE = 20;
  var FLUSH_MS = 5000;
  var SESSION_KEY = "lattice_session_id";
  var buffer = [];
  var userId = null;

  var ua = navigator.userAgent;
  var sessionMeta = {
    browser: ua.indexOf("Firefox/") > -1 ? "Firefox" : ua.indexOf("Edg/") > -1 ? "Edge" : ua.indexOf("Chrome/") > -1 ? "Chrome" : ua.indexOf("Safari/") > -1 ? "Safari" : "Other",
    os: ua.indexOf("Win") > -1 ? "Windows" : ua.indexOf("Mac") > -1 ? "macOS" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : ua.indexOf("Android") > -1 ? "Android" : ua.indexOf("Linux") > -1 ? "Linux" : "Other"
  };

  function getSessionId() {
    var id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  }

  function flush() {
    if (!buffer.length) return;
    var events = buffer;
    buffer = [];
    var body = JSON.stringify({ events: events });
    var url = "/api/collect/events";
    if (navigator.sendBeacon) {
      var sent = navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      if (sent) return;
    }
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true }).catch(function () {});
  }

  function enqueue(evt) {
    if (trackingDisabled) return;
    buffer.push(evt);
    if (buffer.length >= BUFFER_SIZE) flush();
  }

  function track(type, element) {
    var evt = { sessionId: getSessionId(), eventType: type, page: location.pathname, metadata: sessionMeta };
    if (userId) evt.userId = userId;
    if (element) evt.element = element;
    enqueue(evt);
  }

  // Track initial page view
  track("page_view");

  // Try to get userId from auth check; disable tracking for admins
  var trackingDisabled = false;
  fetch("/api/auth/check", { credentials: "include" })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d.isAdmin) { trackingDisabled = true; buffer = []; return; }
      if (d.userId) userId = d.userId;
    })
    .catch(function () {});

  // Delegated click listener for [data-track] elements
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-track]");
    if (el) track("click", el.getAttribute("data-track"));
  });

  // Capture-phase listener for video play events (play doesn't bubble)
  document.addEventListener("play", function (e) {
    if (e.target.dataset && e.target.dataset.track) track("video_play", e.target.dataset.track);
  }, true);

  // Flush on page hide
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flush();
  });

  setInterval(flush, FLUSH_MS);
})();
