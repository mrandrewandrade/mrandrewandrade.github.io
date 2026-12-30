# Relief Workshop

Turn a filled SVG into a closed binary STL in a browser. The editor uses plain HTML, CSS and JavaScript. It works on GitHub Pages and as a standalone file. All modelling happens locally. There are no runtime dependencies, accounts or automatic uploads.

## Try a relief

Open [Relief Workshop](https://andrewandrade.ca/tools/relief-workshop/) or download [the offline edition](relief-workshop.html) and open it directly in a browser.

1. Start with **Alpine lake** or choose **Import SVG**. For lettering or a badge, convert type and strokes to filled paths first. Check the holes inside letters in **2D artwork**.
2. Click a region in either view or the list. The top of the list is the front of the artwork. Use the eye buttons to uncover overlapping regions. Drag the 3D model or use the arrow keys to rotate it. Use the zoom and fit buttons to inspect small details.
3. Set the width, border and base thickness in millimetres. The border is included in the width. Set each region's height above the base. A zero-height fill goes back to the base. Hiding it reveals the underlying region instead.
4. Choose a flat, bevelled or rounded profile. Edge width is measured inward. Thin shapes may never reach the full requested height. The dimensions below the preview give width, height and actual maximum thickness.
5. Choose a surface detail level. Compare the displayed sample spacing with the smallest features. Check both views again, then use **Save project** for editable JSON and **Export STL** for the solid.

Use **Open project** to resume a downloaded project. The undo and redo buttons track up to 32 edits in the current session. If browser storage is available, **Recover last edit** restores one local backup after reloading. A new edit replaces that backup. On shared devices, download the JSON and uncheck **Keep a local recovery copy** to clear the backup and stop saving for this session. File-based storage can vary across browsers. Keep a separate copy of important work.

## First carving with Sienci CAMLab

The editor exports the design. Import it manually into [Sienci CAMLab](https://camlab.sienci.com/). Opening the link does not transfer any files.

- Confirm millimetres and check all three dimensions against Relief Workshop. STL has no standard unit declaration. At Standard detail, the unmodified example should measure **160 × 121 × 11 mm**, including the base.
- With the operator, identify the exact machine, controller, usable travel, material, measured stock, fixture locations and work zero. Confirm cutter geometry, stickout, feeds, speeds, depths and clearances for that setup.
- Prepare roughing and finishing in CAMLab. Inspect the toolpath preview for missed detail, collisions, stock removal and remaining base thickness. Generate G-code for the confirmed setup there. Review it with the operator before running it through gSender.

A closed mesh does not establish that a cutter fits the design. The preview shows model geometry with illustrative shading. It does not simulate machining, workholding, tool access or machine limits.

## SVG and geometry limits

Use a viewBox or absolute width and height, proportions between 1:10 and 10:1, up to 160 regions and an SVG under 2 MB. Filled paths, rectangles, circles, ellipses, polygons, polylines, group transforms, solid fills and compound fill rules are supported. The import keeps visible fills with nonzero opacity. Opacity is not a height control. Each element is one region, including disconnected parts of a compound path.

Expand use references and flatten styles before import. Text, strokes, stylesheets, gradients, images, clipping paths, masks, filters and nested SVG viewports are unsupported. Unsupported content may be skipped or look different. Review the 2D fills. Later fills replace earlier heights. A hole exposes the next visible region or the base. Holes do not cut through the underside.

The model is a single-valued heightfield on a rectangular base. The longest side has 128, 256 or 384 intervals. The preview and STL use the same surface samples and diagonal directions. Even flat tops have sampled transitions. Curves and edge distances are approximate. Details below the grid spacing can disappear. There are no undercuts. Side walls and a triangulated bottom close the mesh.

## Development

The static site serves `index.html` and its relative modules. From this directory, run `python3 -m http.server 8080` and open `http://localhost:8080/`. On Windows, use `python` if that is the installed Python 3 command.

- `app.js` handles interaction, history and project files. `art.js` contains the example and icons.
- `svg.js` rebuilds supported SVG geometry and renders per-region masks. `preview.js` draws the depth-buffered model and maps clicks to regions.
- `core.js` computes dimensions, distance fields, surface heights and binary STL facets.

Run `npm test` with Node 22 for geometry and binary mesh checks. Run `python3 build.py` after edits. Commit both generated files, `relief-workshop.html` and `source.zip`. The archive includes source, tests, documentation and the MIT licence. Add new source files to the build list.

For the optional browser test, install Python Playwright in a development environment, run `python3 -m playwright install chromium`, then run `python3 tests/workflow.py`. Set `BROWSER_CHANNEL=chrome` to use installed Chrome. The test checks the ZIP, serves a local Pages-style path and opens the offline file. It tests selection, transformed holes, overlay order, dimensions, project recovery, old projects, mobile layouts, external requests and the downloaded mesh. It does not contact CAMLab or operate hardware.

## Licence

[MIT](LICENSE). The surrounding personal website keeps its existing licence. Relief Workshop is independent of Sienci Labs.
