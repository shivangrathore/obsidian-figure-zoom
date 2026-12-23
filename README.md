# Figure Zoom

Click any image or Mermaid diagram in a note to view it over the whole Obsidian window, with zoom, pan, and fit controls.

![Figure Zoom showing a diagram over the Obsidian window](images/screenshot.png)

The figure opens inside the Obsidian window, not in operating-system fullscreen, so your other windows and the Obsidian title bar stay where they are.

## Features

- Works on images (PNG, JPEG, SVG files, and more) and on Mermaid diagrams.
- Opens fitted to the window. Small figures are scaled up and large ones scaled down.
- Toolbar at the bottom centre with **−**, the current zoom level, **+**, **Fit**, **1:1** (actual size), and **✕** (close). It fades out after 2 seconds without mouse movement and comes back when you move the mouse, click, scroll, or press a key. It stays while the pointer is on it.
- Mouse wheel or trackpad pinch zooms at the cursor.
- Drag to move the figure. Double-click to zoom in at that spot.
- Works in Reading view and Live Preview, and in pop-out windows.
- Mermaid diagrams stay sharp at any zoom level because they're shown as vector graphics.

## Usage

| Action | Result |
| --- | --- |
| Click a figure | Open it over the window |
| Mouse wheel / pinch | Zoom at the cursor |
| Drag | Move the figure |
| Double-click the figure | Zoom in at that point |
| `+` / `−` | Zoom in / out |
| `0` | Fit to window |
| `1` | Actual size (100%) |
| Arrow keys | Move the figure |
| `Esc`, **✕**, or click the dark background | Close |

To get Obsidian's normal click behaviour on a figure, hold **Ctrl**, **Alt**, **Shift**, or **Cmd** while clicking. For example, use this to edit a Mermaid block in Live Preview. The block's own edit button keeps working as usual.

Images smaller than 40 × 40 pixels, such as icons, are ignored.

## Installation

### From the community plugin directory

Once the plugin is listed, open **Settings → Community plugins → Browse**, search for **Figure Zoom**, select **Install**, then **Enable**.

### With BRAT

1. Install and enable the [BRAT](https://obsidian.md/plugins?id=obsidian42-brat) plugin.
2. Run the **BRAT: Add a beta plugin for testing** command.
3. Enter `https://github.com/shivangrathore/obsidian-figure-zoom` and select **Add plugin**.

### Manually

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/shivangrathore/obsidian-figure-zoom/releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/figure-zoom/`.
3. Reload Obsidian, then enable **Figure Zoom** in **Settings → Community plugins**.

## Customising the look

The overlay uses CSS variables that you can override with a [CSS snippet](https://help.obsidian.md/Extending+Obsidian/CSS+snippets):

```css
.fz-overlay {
  --fz-backdrop: rgba(0, 0, 0, 0.88);       /* background behind the figure */
  --fz-hint-color: rgba(255, 255, 255, 0.7); /* hint text at the bottom */
}
```

## Development

The plugin is plain JavaScript with no build step. `main.js` is the source.

To test without Obsidian, open `test/harness.html` in a browser with one of these suffixes. Each prints `PASS` / `FAIL` results on the page:

- `#img`: clicking an image
- `#svg`: clicking a Mermaid-style diagram
- `#interact`: wheel, buttons, keys, drag, and closing
- `#frameless`: fitted figures stay clear of the window buttons Obsidian draws on Windows and Linux
- `#autohide`: toolbar hides after 2 seconds without input and comes back on movement

## License

[MIT](LICENSE)
