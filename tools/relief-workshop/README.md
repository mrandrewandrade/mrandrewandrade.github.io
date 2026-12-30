# Relief Workshop

A small, dependency-free, MIT-licensed SVG relief editor. Runs locally in a browser. Fusion is not required. Sienci CAMLab is the agreed CAM application for the first carving. This editor exports an STL and does not generate G-code.

## Run locally

Download `relief-workshop.html` using the Offline copy link, then open it directly in a browser. It includes the editor code and styles, with no server, installation or network connection required for editing and STL export. CAMLab remains a separate online application.

For source development, unzip `source.zip`, run `python3 -m http.server 8080` from its folder and open `http://localhost:8080`. Run `python3 build.py` after editing source to regenerate the standalone offline HTML and source archive.

## Workflow

Import plain SVG artwork, choose regions, set heights and edge profiles, and export a closed binary STL. Import that STL into [Sienci CAMLab](https://camlab.sienci.com/) in millimetres. Configure stock, tools, work origin and cutting operations for the actual machine. Simulate and review before running through gSender.

Widths, heights, transition widths and STL coordinates use millimetres. STL does not encode a unit declaration; confirm millimetres in CAM. Base thickness is the underside-to-background distance. Region heights are measured above that background. Maximum total model height is the base thickness plus the highest visible region. Stock thickness and work zero are set in CAM, not in this editor.

## Supported SVG

Filled paths, rectangles, circles, ellipses, polygons, polylines and group transforms. Compound paths with holes work through SVG fill rules. Artwork regions retain painter order; a later region replaces earlier heights wherever it is filled. A height of zero returns a region to the base height. Hidden regions have no effect.

Convert text and strokes to filled paths. CSS stylesheets, gradients, images, use references, clipping paths, masks and filters are not supported. Unsupported elements are discarded. Files are sanitized to supported vector elements and attributes before rasterization. The editor has no external runtime dependencies or network requests; only opening external links accesses another service.

## Geometry and limitations

Geometry is a regular sampled heightfield with a rectangular base, a triangulated bottom and closed side walls. Resolution is the sample count along the longest dimension. Preview uses a coarser sample grid. Flat tops have a sampled edge transition, not exact vertical vector walls. Details smaller than the sample spacing may vanish. Dome and bevel profiles use an approximate distance field. Narrow features may not reach the requested full height.

The editor does not account for cutter radius, shank or holder collisions, undercuts, workholding, machine limits, feeds, speeds or stock removal. These belong in CAM. The STL output is a design model, not validated machining instructions.

Save a project JSON to retain artwork and settings. Projects are downloaded, not automatically stored in this browser. Treat browser refreshes as potentially discarding unsaved work.

## Development

Published as a static tool at https://andrewandrade.ca/tools/relief-workshop/ . No ChatGPT runtime or account is required. The parent website retains its existing licence; this self-contained tool has its own MIT licence.

The website source runs without a build step. Regenerate the offline HTML and source ZIP with `python3 build.py` after source edits. `core.js` contains the heightfield and closed STL export. `app.js` contains SVG import, project persistence and the canvas preview. Geometry tests use Node's built-in runner: `node --test tests/*.test.mjs`.

First milestone: make one relief model, export the STL, prepare roughing and finishing in CAMLab, and review it with the Sienci operator before carving. Confirm the imported model dimensions against those shown in this editor. Stock size, work origin, cutters and cutting parameters must match the actual setup. Evaluate the result before expanding the editor or integrating CAM.

CAMLab is a fork of an earlier Kiri:Moto version. Kiri:Moto is another compatible CAM option: https://grid.space/kiri/ . This application is independent and does not claim affiliation with Sienci Labs or Grid.Space.

## Licence

MIT. See LICENSE. No third-party runtime code is bundled.
