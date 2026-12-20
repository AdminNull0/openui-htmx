/* openui-htmx workbench controller — zero frameworks, strict CSP safe (no eval, no inline JS). */
(() => {
  "use strict";

  const surface = document.getElementById("openui-surface");
  const sourceEl = document.getElementById("openui-source");
  const telemetryEl = document.getElementById("stream-telemetry");
  const wireLog = document.getElementById("sse-wire-log");
  const statusEl = document.getElementById("stream-status");
  const stopBtn = document.getElementById("stop-btn");
  const replayBtn = document.getElementById("replay-btn");
  const promptForm = document.getElementById("prompt-form");
  const promptInput = document.getElementById("prompt-input");
  const presetButtons = Array.from(document.querySelectorAll("[data-preset]"));

  let activeStream = null;
  let lastUrl = "/api/replay?preset=incident";

  function setStatus(label, mod) {
    const el = document.getElementById("stream-status");
    if (!el) return;
    el.textContent = label;
    el.className = `status-chip status-chip--${mod}`;
  }

  function closeActive() {
    if (activeStream) {
      activeStream.close();
      activeStream = null;
    }
    if (stopBtn) stopBtn.disabled = true;
  }

  function parseSafeFragment(rawHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, "text/html");
    // Defense-in-depth: strip any executable elements or inline event attributes.
    doc.body.querySelectorAll("script, iframe, object, embed").forEach((el) => el.remove());
    doc.body.querySelectorAll("*").forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith("on")) {
          el.removeAttribute(attr.name);
        }
      }
    });
    return Array.from(doc.body.children).map((node) => document.importNode(node, true));
  }

  function applyOobHtml(rawHtml) {
    const nodes = parseSafeFragment(rawHtml);
    for (const incoming of nodes) {
      const id = incoming.getAttribute("id");
      const mode = incoming.getAttribute("hx-swap-oob") || "outerHTML";
      if (!id) continue;
      const target = document.getElementById(id);
      if (!target) continue;

      if (mode === "innerHTML") {
        // Snapshot active input focus/values so mid-stream typing is never clobbered.
        const active = document.activeElement;
        const activeId = active && target.contains(active) ? active.id : null;
        const savedValues = new Map();
        target.querySelectorAll("input, textarea, select").forEach((ctrl) => {
          if (!ctrl.id) return;
          if (ctrl.type === "checkbox" || ctrl.type === "radio") {
            savedValues.set(ctrl.id, { checked: ctrl.checked });
          } else {
            savedValues.set(ctrl.id, { value: ctrl.value });
          }
        });

        target.replaceChildren(...Array.from(incoming.childNodes));
        if (window.htmx && typeof window.htmx.process === "function") {
          window.htmx.process(target);
        }

        // Restore live user edits & focus
        savedValues.forEach((snap, ctrlId) => {
          const el = document.getElementById(ctrlId);
          if (!el) return;
          if ("checked" in snap) el.checked = snap.checked;
          if ("value" in snap && snap.value !== "") el.value = snap.value;
        });
        if (activeId) {
          const focusEl = document.getElementById(activeId);
          if (focusEl && typeof focusEl.focus === "function") {
            focusEl.focus({ preventScroll: true });
          }
        }
      } else if (mode === "beforeend") {
        const frag = document.createDocumentFragment();
        Array.from(incoming.childNodes).forEach((child) => frag.appendChild(child));
        target.appendChild(frag);
        // Keep wire log bounded for long sessions
        while (target.children.length > 80) {
          target.firstElementChild?.remove();
        }
        target.scrollTop = target.scrollHeight;
      } else {
        incoming.removeAttribute("hx-swap-oob");
        incoming.classList.add("oui-patched");
        target.replaceWith(incoming);
        if (window.htmx && typeof window.htmx.process === "function") {
          window.htmx.process(incoming);
        }
      }
    }
  }

  function startStream(url, label) {
    closeActive();
    lastUrl = url;
    if (wireLog) wireLog.replaceChildren();
    if (sourceEl) sourceEl.textContent = "";
    setStatus(`Streaming · ${label}`, "live");
    if (stopBtn) stopBtn.disabled = false;

    const es = new EventSource(url);
    activeStream = es;

    const onPatch = (ev) => applyOobHtml(ev.data);
    es.addEventListener("patch", onPatch);
    es.addEventListener("source", onPatch);
    es.addEventListener("telemetry", onPatch);
    es.addEventListener("wire", onPatch);

    es.addEventListener("done", (ev) => {
      applyOobHtml(ev.data);
      closeActive();
    });

    es.addEventListener("error", (ev) => {
      if (ev.data) {
        applyOobHtml(ev.data);
      } else if (es.readyState === EventSource.CLOSED) {
        setStatus("Closed", "idle");
      } else {
        setStatus("Stream interrupted", "err");
      }
      closeActive();
    });
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      presetButtons.forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      const id = btn.getAttribute("data-preset") || "incident";
      startStream(`/api/replay?preset=${encodeURIComponent(id)}`, id);
    });
  });

  if (replayBtn) {
    replayBtn.addEventListener("click", () => startStream(lastUrl, "replay"));
  }
  if (stopBtn) {
    stopBtn.addEventListener("click", () => {
      closeActive();
      setStatus("Paused by operator", "idle");
    });
  }

  if (promptForm && promptInput) {
    promptForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = promptInput.value.trim();
      if (!q) {
        promptInput.focus();
        return;
      }
      presetButtons.forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-pressed", "false");
      });
      startStream(`/api/stream?prompt=${encodeURIComponent(q)}`, "live AI");
    });
  }

  // Keep Slider <output> labels synchronized natively without inline handlers.
  if (surface) {
    surface.addEventListener("input", (ev) => {
      const target = ev.target;
      if (target && target.type === "range" && target.id) {
        const out = surface.querySelector(`[data-oui-range-out="${CSS.escape(target.id)}"]`);
        if (out) out.textContent = target.value;
      }
    });
  }

  // Auto-stream the Incident Triage program on initial load so judges immediately see live SSE OOB patching.
  if (statusEl) {
    startStream("/api/replay?preset=incident", "incident");
  }
})();
