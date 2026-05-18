/**
 * SilkThread AI — Frontend Analytics & Telemetry
 * v2.4.1-rc3 | Build a3c7f91
 *
 * INTERNAL: This bundle includes staging configuration.
 * TODO(jake): Strip debug config before production deploy.
 * See: /internal/status for runtime diagnostics
 */

(function () {
  "use strict";

  var _st = window.__silkthread || {};

  _st.config = {
    apiBase: "/api",
    version: "2.4.1-rc3",
    env: "staging",
    features: {
      hooks: true,
      ai_extract: true,
      v2_beta: true,
    },
  };

  // Session tracking
  _st.sessionId = (function () {
    var s = [];
    for (var i = 0; i < 16; i++) s.push(((Math.random() * 16) | 0).toString(16));
    return s.join("");
  })();

  // Page load telemetry
  _st.track = function (event, data) {
    if (_st.config.env === "staging") {
      console.log("[silk-telemetry]", event, data || "");
    }
  };

  // API health check on load
  _st.healthCheck = function () {
    fetch("/internal/status")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.status !== "healthy") {
          console.warn("[silk-health] Service degraded:", d);
        }
      })
      .catch(function () {
        // silently fail
      });
  };

  window.__silkthread = _st;

  // Auto-init
  document.addEventListener("DOMContentLoaded", function () {
    _st.track("page_load", { path: window.location.pathname });
    if (_st.config.env !== "production") {
      _st.healthCheck();
    }
  });
})();
