"use strict";
// Figure Zoom
// Click an image or a Mermaid diagram in a note to open it over the whole
// Obsidian window (not OS fullscreen) with zoom controls.
//   Buttons: − + Fit 1:1 ✕   Wheel: zoom at cursor   Drag: move
//   Double-click figure: zoom in   Keys: + − 0 (fit) 1 (1:1) arrows Esc
// Hold Ctrl/Alt/Shift/Cmd while clicking to get Obsidian's normal behaviour.

const { Plugin } = require("obsidian");

const MIN_SCALE = 0.05;
const MAX_SCALE = 40;
const STEP = 1.25;
const PAD = 24; // free space around a fitted figure
const BAR_GAP = 14; // space between the toolbar and a fitted figure
const MIN_IMG = 40; // ignore icons and tiny images (px)

function clamp(v) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
}

class FigureViewer {
  constructor(plugin, source, doc) {
    this.plugin = plugin;
    this.doc = doc;
    this.win = doc.defaultView || window;
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.drag = null;
    this.moved = false;
    this.downOnContent = false;

    const el = (tag, cls, parent) => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (parent) parent.appendChild(e);
      return e;
    };

    this.overlay = el("div", "fz-overlay");
    this.overlay.tabIndex = -1;
    this.stage = el("div", "fz-stage", this.overlay);
    this.content = el("div", "fz-content", this.stage);

    if (source.kind === "img") {
      const img = el("img", null, this.content);
      img.src = source.el.currentSrc || source.el.src;
      img.alt = source.el.alt || "";
      img.draggable = false;
      this.media = img;
    } else {
      this.content.classList.add("fz-svg");
      const orig = source.el;
      const clone = orig.cloneNode(true);
      let w = 0;
      let h = 0;
      const vb = orig.viewBox && orig.viewBox.baseVal;
      if (vb && vb.width && vb.height) {
        w = vb.width;
        h = vb.height;
      }
      if (!w || !h) {
        const r = orig.getBoundingClientRect();
        w = r.width;
        h = r.height;
      }
      clone.setAttribute("width", String(w));
      clone.setAttribute("height", String(h));
      // Mermaid sized its labels with the note's font, so reuse that font.
      const cs = this.win.getComputedStyle(orig);
      this.content.setCssProps({
        "--fz-font-family": cs.fontFamily,
        "--fz-font-size": cs.fontSize,
        "--fz-line-height": cs.lineHeight,
        "--fz-color": cs.color,
      });
      this.content.appendChild(clone);
      this.media = clone;
    }

    const bar = el("div", "fz-toolbar", this.overlay);
    this.bar = bar;
    const btn = (text, title, fn) => {
      const b = el("button", "fz-btn", bar);
      b.textContent = text;
      b.setAttribute("aria-label", title);
      b.title = title;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        fn();
      });
      return b;
    };
    btn("−", "Zoom out (−)", () => this.zoomBy(1 / STEP));
    this.label = el("span", "fz-zoom-label", bar);
    btn("+", "Zoom in (+)", () => this.zoomBy(STEP));
    btn("Fit", "Fit to window (0)", () => this.fit());
    btn("1:1", "Actual size (1)", () => this.actual());
    btn("✕", "Close (Esc)", () => this.close());

    const hint = el("div", "fz-hint", this.overlay);
    hint.textContent = "Wheel: zoom · Drag: move · Double-click: zoom in · Esc: close";

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onStageClick = this.onStageClick.bind(this);
    this.onDblClick = this.onDblClick.bind(this);
    this.onKey = this.onKey.bind(this);
  }

  open() {
    this.doc.body.appendChild(this.overlay);
    this.overlay.setCssProps({ "--fz-safe-top": `${this.titlebarBottom()}px` });
    this.plugin.viewers.add(this);
    this.stage.addEventListener("pointerdown", this.onPointerDown);
    this.stage.addEventListener("pointermove", this.onPointerMove);
    this.stage.addEventListener("pointerup", this.onPointerUp);
    this.stage.addEventListener("pointercancel", this.onPointerUp);
    this.stage.addEventListener("wheel", this.onWheel, { passive: false });
    this.stage.addEventListener("click", this.onStageClick);
    this.stage.addEventListener("dblclick", this.onDblClick);
    this.doc.addEventListener("keydown", this.onKey, true);

    const ready = () => {
      this.fit();
      this.win.requestAnimationFrame(() => this.overlay.classList.add("fz-visible"));
      this.overlay.focus({ preventScroll: true });
    };
    if (this.media.tagName === "IMG" && !(this.media.complete && this.media.naturalWidth)) {
      this.media.addEventListener("load", ready, { once: true });
      this.media.addEventListener("error", ready, { once: true });
    } else {
      ready();
    }
  }

  close() {
    this.stage.removeEventListener("pointerdown", this.onPointerDown);
    this.stage.removeEventListener("pointermove", this.onPointerMove);
    this.stage.removeEventListener("pointerup", this.onPointerUp);
    this.stage.removeEventListener("pointercancel", this.onPointerUp);
    this.stage.removeEventListener("wheel", this.onWheel);
    this.stage.removeEventListener("click", this.onStageClick);
    this.stage.removeEventListener("dblclick", this.onDblClick);
    this.doc.removeEventListener("keydown", this.onKey, true);
    this.overlay.remove();
    this.plugin.viewers.delete(this);
  }

  // On Windows and Linux with a custom window frame, Obsidian draws its
  // window buttons in a .titlebar strip above all modals. Returns the
  // strip's bottom edge so the toolbar can sit below it (0 if not shown).
  titlebarBottom() {
    const tb = this.doc.querySelector(".titlebar");
    if (!tb) return 0;
    const r = tb.getBoundingClientRect();
    if (r.height <= 0 || r.top > 1 || r.bottom > 200) return 0;
    return Math.round(r.bottom);
  }

  size() {
    return {
      W: this.stage.clientWidth,
      H: this.stage.clientHeight,
      T: this.bar.offsetTop + this.bar.offsetHeight + BAR_GAP,
      w: this.content.offsetWidth,
      h: this.content.offsetHeight,
    };
  }

  apply() {
    this.content.setCssProps({
      "--fz-tx": `${this.tx}px`,
      "--fz-ty": `${this.ty}px`,
      "--fz-scale": String(this.scale),
    });
    this.label.textContent = Math.round(this.scale * 100) + "%";
  }

  fit() {
    const { W, H, T, w, h } = this.size();
    if (!w || !h) return;
    this.scale = clamp(Math.min((W - 2 * PAD) / w, (H - T - PAD) / h));
    this.tx = (W - w * this.scale) / 2;
    this.ty = T + (H - T - PAD - h * this.scale) / 2;
    this.apply();
  }

  actual() {
    const { W, H, T, w, h } = this.size();
    this.scale = 1;
    this.tx = (W - w) / 2;
    this.ty = h < H - T - PAD ? T + (H - T - PAD - h) / 2 : T;
    this.apply();
  }

  zoomAt(px, py, factor) {
    const next = clamp(this.scale * factor);
    const k = next / this.scale;
    this.tx = px - (px - this.tx) * k;
    this.ty = py - (py - this.ty) * k;
    this.scale = next;
    this.apply();
  }

  zoomBy(factor) {
    const { W, H } = this.size();
    this.zoomAt(W / 2, H / 2, factor);
  }

  onWheel(e) {
    e.preventDefault();
    const r = this.stage.getBoundingClientRect();
    const unit = e.deltaMode === 1 ? 0.05 : 0.0015; // lines vs pixels
    this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * unit));
  }

  onPointerDown(e) {
    if (e.button !== 0) return;
    this.downOnContent = this.content.contains(e.target);
    this.drag = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
    this.moved = false;
    try {
      this.stage.setPointerCapture(e.pointerId);
    } catch (_) {
      // pointer capture is optional
    }
    this.stage.classList.add("fz-dragging");
    e.preventDefault();
  }

  onPointerMove(e) {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) this.moved = true;
    this.tx = this.drag.tx + dx;
    this.ty = this.drag.ty + dy;
    this.apply();
  }

  onPointerUp(e) {
    if (!this.drag) return;
    this.drag = null;
    this.stage.classList.remove("fz-dragging");
    try {
      this.stage.releasePointerCapture(e.pointerId);
    } catch (_) {
      // pointer capture is optional
    }
  }

  onStageClick() {
    if (this.moved) {
      this.moved = false;
      return;
    }
    if (!this.downOnContent) this.close(); // click on the empty backdrop closes
  }

  onDblClick(e) {
    if (!this.downOnContent) return;
    const r = this.stage.getBoundingClientRect();
    this.zoomAt(e.clientX - r.left, e.clientY - r.top, 2);
  }

  onKey(e) {
    const pan = 60;
    let handled = true;
    switch (e.key) {
      case "Escape": this.close(); break;
      case "+": case "=": this.zoomBy(STEP); break;
      case "-": case "_": this.zoomBy(1 / STEP); break;
      case "0": this.fit(); break;
      case "1": this.actual(); break;
      case "ArrowLeft": this.tx += pan; this.apply(); break;
      case "ArrowRight": this.tx -= pan; this.apply(); break;
      case "ArrowUp": this.ty += pan; this.apply(); break;
      case "ArrowDown": this.ty -= pan; this.apply(); break;
      default: handled = false;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
}

module.exports = class FigureZoomPlugin extends Plugin {
  onload() {
    this.viewers = new Set();
    const onClick = (e) => this.handleClick(e);
    const onMouseDown = (e) => this.handleMouseDown(e);
    const listen = (doc) => {
      this.registerDomEvent(doc, "click", onClick, { capture: true });
      this.registerDomEvent(doc, "mousedown", onMouseDown, { capture: true });
    };
    listen(activeDocument);
    this.registerEvent(this.app.workspace.on("window-open", (win) => listen(win.doc)));
  }

  onunload() {
    for (const v of Array.from(this.viewers)) v.close();
  }

  // Returns {kind, el} for a zoomable figure under the event, or null.
  figureFor(e) {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return null;
    const t = e.target;
    if (!t || typeof t.closest !== "function") return null;
    if (t.closest(".fz-overlay, .edit-block-button, button")) return null;
    if (!t.closest(".markdown-preview-view, .markdown-source-view")) return null;

    const mermaid = t.closest(".mermaid");
    if (mermaid) {
      const svg = mermaid.querySelector("svg");
      return svg ? { kind: "svg", el: svg } : null;
    }
    const img = t.closest("img");
    if (img && (img.currentSrc || img.src)) {
      const r = img.getBoundingClientRect();
      if (r.width >= MIN_IMG && r.height >= MIN_IMG) return { kind: "img", el: img };
    }
    return null;
  }

  // Stop the editor from moving the cursor into a figure (Live Preview).
  handleMouseDown(e) {
    if (!this.figureFor(e)) return;
    e.preventDefault();
    e.stopPropagation();
  }

  handleClick(e) {
    const fig = this.figureFor(e);
    if (!fig) return;
    e.preventDefault();
    e.stopPropagation();
    new FigureViewer(this, fig, e.target.ownerDocument).open();
  }
};
