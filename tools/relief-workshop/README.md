# LayerCarve by TechEdu Commons

**Turn layered artwork into 3D reliefs.**

Start with a photo, heightmap, SVG or transparent PNG layers. Set heights and export a closed binary STL in a browser. The editor uses plain HTML, CSS and JavaScript. It works on GitHub Pages and as a standalone file. All modelling happens locally. Only the optional AI depth estimator needs an external download. Your images stay on your device.

Existing Relief Workshop links, recovery copies and saved project files remain compatible.

## Choose an output

Import a filled SVG or choose **Photo or heightmap → Photo** and load a PNG or JPEG. Set the panel width. Under **Make from this design**, click a picture to choose an output. **Relief STL** and **Heightmap PNG** download immediately. Other buttons open their tool. The small renders illustrate the methods using the current design, with separate examples for the starburst and spacing test. Open a tool to see the effect of its settings. These operations run locally and preserve the editable original.

- **3D relief** exports the model as a closed STL. **Heightmap** saves the sampled heights. **V-bit relief preview** estimates the finish.
- **[Flat lithophane](https://andrewandrade.ca/tools/relief-workshop/#litho)** maps darker artwork to thicker material. Enter minimum and maximum thickness in mm. Averaging combines nearby samples before rounding to the nearest print layer within the thickness limits. Set either value to zero to skip that step. A translucent panel viewed with light behind it is the intended use. Preview brightness is illustrative. Physical size follows the model, up to 640 preview intervals. Use **Make light areas thicker** to reverse the mapping. Optional opacity mode uses partially transparent photo pixels as thickness values. Transparent areas normally show the artwork underneath or a white background.
- **[Diamond drag](https://andrewandrade.ca/tools/relief-workshop/#hatch)** makes hatch lines or crosshatching. Export centre lines to SVG or DXF for separate CAM setup.
- **[Drilled halftone dots](https://andrewandrade.ca/tools/relief-workshop/#dots)** vary diameter with tone. Choose **One diameter** to vary mark density using error diffusion instead. The CSV lists X from the left, Y from the bottom and target mark diameter, all in mm. The DXF uses the same origin. It is a drawing and the CSV has no drilling depths. Verify the mark size with a test piece and set up drilling independently in CAM.
- **Starburst** and **Spacing test** generate separate patterns sized to the page.

The picture buttons start new engraving patterns from visible artwork on white. The **Engraving patterns** shortcut keeps its height-based default. Use **Mark density** to change this and **Invert tones** to reverse the result. PNG stacks are region masks. Use Photo to retain continuous image tones. Projects keep the last valid edited panel settings and one pattern. The primary Export STL button always saves the ordinary relief.

The flat panel is an independent JavaScript implementation informed by the [FreeCAD Lithophane Workbench documentation](https://github.com/furti/FreeCAD-Lithophane/blob/master/README.md). It uses LayerCarve sampling and luminance and has no FreeCAD dependency. Cylinders, mesh Boolean operations and exact FreeCAD mesh matching are outside this workflow.

## Try a relief

Open [LayerCarve](https://andrewandrade.ca/tools/relief-workshop/) or download [the offline edition](relief-workshop.html) and open it directly in a browser. Both start with the Mississauga Firefighters Local 1212 plaque. Opening an example preserves the recovery copy.

## Explore the same badge four ways

- [Layered SVG](https://andrewandrade.ca/tools/relief-workshop/#svg) opens the original traced artwork with 24 editable regions. Try hiding the stars or changing the height of the centre F. Download the SVG to edit its paths. Save the project to keep heights and edge profiles.
- [PNG layers](https://andrewandrade.ca/tools/relief-workshop/#stack) renders those same regions into 24 aligned transparent images locally. It demonstrates the workflow for exported Photoshop or Photopea layers.
- [Heightmap](https://andrewandrade.ca/tools/relief-workshop/#heightmap) combines the regions into one grayscale surface. Lighter pixels are higher.
- [Photo](https://andrewandrade.ca/tools/relief-workshop/#photo) opens the earlier small practice design, which uses brightness from the original PNG in a single layer.

Choose **Alpine lake** to try a second SVG or **Firefighters** to return to the layered badge.

1. Start with **Alpine lake**, choose **Import SVG**, or select several **PNG layers**. In a vector editor such as Vectorpea, name filled paths and groups and outline type and strokes. In Photoshop or Photopea, export one transparent PNG per layer at full canvas size. Number files from 01 at the bottom. Keep transparent margins. Check letter openings in **2D artwork**.
2. Click a layer in either view or search by name. Move it forward or backward with the arrows. The top layer is in front. The eye button hides a layer. Drag the 3D model or use the arrow keys to rotate it.
3. Choose **mm** or **in**. Set width, border and base thickness. The width includes the border. For a shaped plaque, choose **Follow bottom layer** to disable the rectangular border and clip to the lowest layer. Model dimensions are stored in mm. Switching display units never rescales the solid.
4. Set each layer's height above the base and choose flat, bevelled or rounded edges. Layer colour identifies a shape. Its height comes from your settings. Sloped edges blend into the layer underneath across the chosen inward width. Narrow shapes may never reach full height. Copy the selected height and profile to other members of the nearest named SVG group when appropriate.
5. Choose surface detail and compare sample spacing with the smallest features. **Save project** downloads editable JSON including the artwork and unit preference. **Export STL** downloads geometry in millimetres. The completed export reports its dimensions.

Use **Open project** to resume a downloaded project. The undo and redo buttons track up to 32 edits in the current session. If browser storage is available, **Recover last edit** restores one local backup after reloading. A new edit replaces that backup. On shared devices, download the JSON and uncheck **Keep a local recovery copy** to clear the backup and stop saving for this session. File-based storage can vary across browsers. Keep a separate copy of important work.

## Experiment with depth

Open [the scallop example](https://andrewandrade.ca/tools/relief-workshop/#scallop) or choose **Photo or heightmap** and **Try a scallop**. Drag the model and change its height. Try **Invert heights** to turn the raised shell into an impression.

| Method | What to use | How it works |
| --- | --- | --- |
| Heightmap | A painted, scanned or rendered grayscale PNG | Black sits on the base. White reaches the selected height. With a 6 mm height setting, middle gray rises about 3 mm. |
| Photo | One PNG or JPEG | Brightness sets height. A dark eyebrow or a shadow can become a groove. |
| Four lights | Four matching photos of a stationary matte object | Lock the camera, focus and exposure. Move a single lamp left, right, above and below the lens at equal distances and 45° to the camera axis. The editor estimates slopes from opposite light pairs and combines them into a surface. Reflections, hard shadows and movement cause errors. |
| AI depth | One photo with a clear subject | An existing monocular depth model estimates which surfaces are closer. Fine lettering may disappear. This gives relative depth. Choose the physical height yourself. |

Use **Smoothing** to soften noise and **Contrast** to adjust the height range. For crisp letters, choose **Add SVG on top** with the same canvas proportions. You can also start with an SVG and fit a map behind it. Visible layers replace the heights underneath, so choose a high enough setting for raised text. One map can be combined with up to 160 SVG regions. Importing another map replaces it. PNG stacks use their own canvas.

**Save heightmap PNG** flattens the preview to a 16-bit grayscale PNG at preview resolution, with black at the base and white at the highest point. Record the width and height range to reproduce the scale. **Save project** keeps the editable map and layers in a version 3 JSON file. A saved estimate reopens offline. Older projects still open.

Use images under 24 MB each. Non-interlaced 16-bit grayscale PNGs retain their depth in Heightmap mode up to 4.2 megapixels. Other images use browser decoding and are scaled down if needed to 2,048 pixels on the long side, or 800 for Four lights. Try Fine or Carving detail for continuous surfaces. Very dense Precision exports can exceed the face limit.

**AI depth** only requests files when you choose **Download and estimate**. A current browser with WebAssembly and Web Crypto downloads about 39 MB from Hugging Face and jsDelivr, subject to browser caching. The app checks the files against pinned SHA-256 digests and runs inference in a local worker. Other modes work entirely offline.

## Engraving patterns for flat stock

Open the [pattern demo](https://andrewandrade.ca/tools/relief-workshop/#patterns) or choose **Engraving patterns** below the STL controls. Use a rectangular base. The pattern has the same page dimensions as the relief. Pattern controls and downloads always use millimetres. Close the dialog and choose **Save project** to keep the last valid pattern settings with your artwork.

1. Try **Spacing test** on a flat offcut first. It draws four groups of lines. With a 0.5 mm starting value, the groups are spaced 0.5, 0.75, 1 and 1.5 mm apart. Compare gaps, burrs and readability before choosing a spacing. These values describe the drawing only.
2. For **Halftone dots**, circle area varies with the height of visible artwork. Set minimum and maximum diameters and leave room between circles. A two-colour sheet can expose a contrasting core. On single-colour stock the marks rely on texture and shadows.
3. **Hatching** adds parallel lines in steps as the relief rises. **Crosshatching** adds a perpendicular set at higher tones. **Invert tones** reverses this relationship and can mark the background. Dots and hatching use the sampled relief preview before lighting. Inspect fine details and try increasing surface detail.
4. **Starburst** draws radial lines around a clear circular centre. Adjust the opening, ray count and rotation. Like the spacing test, it makes an independent pattern based on the page size. Overlay other artwork in CAD if needed.
5. Use **Save DXF** for LINE or CIRCLE entities, or **Save SVG** for an SVG with physical dimensions. DXF uses a lower-left origin with positive Y up. The page boundary is omitted. Confirm placement against the original page dimensions if a program fits to the marks. Compare entity counts with the preview. Dense patterns can overwhelm some CAM programs. The editor stops at 20,000 marks.

The patterns are 2D designs for separate CAM operations. They do not change the STL. Import lines as centre paths. Choose a suitable operation for circles and verify that your tool can form the smallest mark. Control cut depth, offsets and tool selection in CAM. The 0.1 mm SVG strokes are display widths. Use the saved project to resume editing because the relief importer reads filled shapes only.

Rotary V-engraving and diamond drag are different operations. A [diamond drag tool](https://shop.carbide3d.com/products/mcetcher-diamond-cnc-drag-bit) requires the spindle off. Have the operator verify that the controller and post cannot start it unexpectedly. Check the workholding, tool reach, travel, offsets and clearance for the installed machine. A spacing test gives no guarantee of machine safety.

Design references include the Carbide 3D community's [two-tone HDPE halftones](https://community.carbide3d.com/t/its-hdpe-halftone-saturday/23484), [spacing tests](https://community.carbide3d.com/t/critique-my-first-time-with-mcetcher/104489), [drag engraving example](https://community.carbide3d.com/t/mc-etcher-90-first-cut/32926) and [radial pendant finish](https://community.carbide3d.com/t/brass-fist-pendants/38232). LayerCarve generates its own artwork. A radial line drawing approximates the look of the pendant's machining marks.

## Compare cutters

Open [Compare cutters](https://andrewandrade.ca/tools/relief-workshop/#compare) or choose it under the preview of any rectangular relief. Copy one side to the other, then vary just the diameter, stepover, cutter shape or included V angle. Tap the lettering on either side and choose **Zoom 3×**. Both views and the section follow the same area. The percentages cover the whole design. Orange highlights material left above the target.

The comparison scales the height range to a shared study depth, initially up to 3 mm. It leaves the model and STL unchanged. Each side samples a flat end mill, hemispherical ball nose or sharp V-bit along horizontal rows, including both edges. The row spacing rounds down to fit. For each placement the highest contact across nearby grid points limits the tip. The lowest cutting surface at each sample estimates the finish. The flat-floor ridge is an ideal geometric estimate between rows.

The preview grid can miss small details and tool marks. Zoom enlarges the current samples. This quick comparison is separate from the detailed V-bit study below. Neither models machine motion, holders, tool deflection or workholding. Prepare and verify actual paths in CAM software such as FreeCAD CAM. LayerCarve produces no G-code.

## V-bit CAM preview

Open the [scallop study](https://andrewandrade.ca/tools/relief-workshop/#cam) or choose **V-bit CAM preview** on a rectangular relief. This local geometry experiment helps compare tool shapes and pass spacing before setting up a CAM job.

1. Enter the cutting diameter, included angle, and flat tip width in the indicated units. The example assumes a 6.35 mm cutter with a 60° included angle and a perfect point. Measure the actual cutter separately.
2. Set the preview depth and maximum stepover. Depth scales the visible height range from the highest surface down, initially to at most 1 mm. This leaves the STL unchanged. Match the design height range to the study before comparing it with a separate CAM simulation.
3. Select **Recalculate**. Compare the cross section and orange leftover map. Slide the section line or click either image. Try reducing the stepover from 0.2 to 0.1 mm and compare the number of passes and the flat-floor ridge height. These are examples for comparison only.
4. Close the dialog and save the project to keep recalculated settings. **Save study JSON** downloads independent sampled rows in mm. Y increases down from the top of the image. Each pair gives X from the left and Z from the scaled highest point. This data is for analysis only.

The study uses the preview grid (up to 640 intervals on the long side) and its triangular faces. It offsets an ideal cone along parallel rows, subdivides where straight interpolation would dip into the model, then sweeps the profile along the segments to estimate the remaining surface. Statistics count grid samples. Grid alignment can hide narrow features or create apparent stripes. The flat-floor ridge calculation uses the actual row spacing independently of the grid. Oversized studies are rejected to limit browser work.

The study omits stock outside the design, roughing, entries, links between rows, retracts, machine travel, toolholders, fixtures, tool deflection, material behaviour, feeds, speeds and controller commands. It cannot check collisions or generate G-code. Set up a separate CAM job with the measured stock, workholding, tool and correct postprocessor. Verify the posted program for the actual controller with the operator.

## First carving with Sienci CAMLab

The editor exports the design. Import it manually into [Sienci CAMLab](https://camlab.sienci.com/). Opening the link does not transfer any files.

- Confirm millimetres and check all three dimensions against LayerCarve. STL has no standard unit declaration. The layered Local 1212 plaque measures **210 × 252 × 12.5 mm** with a 5 mm base. The small photo example measures **63.5 × 57.05 × 12.7 mm** with 1 mm of relief. The Alpine lake example measures **160 × 121 × 11 mm**, including the base.
- With the operator, identify the exact machine, controller, usable travel, material, measured stock, fixture locations and work zero. Confirm cutter geometry, stickout, feeds, speeds, depths and clearances for that setup.
- Prepare roughing and finishing in CAMLab. Inspect the toolpath preview for missed detail, collisions, stock removal and remaining base thickness. Generate G-code for the confirmed setup there. Review it with the operator before running it through gSender.

A closed mesh does not establish that a cutter fits the design. The preview shows model geometry with illustrative shading. It does not simulate machining, workholding, tool access or machine limits.

## Layer and geometry limits

Use a viewBox or absolute width and height, proportions between 1:10 and 10:1, up to 160 regions and an SVG under 2 MB. Filled paths, rectangles, circles, ellipses, polygons, polylines, group transforms, solid fills and compound fill rules are supported. The import keeps visible fills with nonzero opacity. Opacity is not a height control. Each element is one region, including disconnected parts of a compound path.

Expand use references and flatten styles before import. Text, strokes, stylesheets, gradients, images, clipping paths, masks, filters and nested SVG viewports are unsupported. Unsupported content may be skipped or look different. Review the 2D fills. Later fills replace earlier heights. A hole exposes the next visible region or the base. Holes do not cut through the underside.

PNG stacks use alpha coverage to locate the shapes and placeholder colours for identification. Use up to 160 PNGs totalling 18 MB, with identical dimensions up to 25 megapixels and 12,000 pixels per side. Native PSD, layer effects and blend modes are unsupported. Save large projects to disk because browser storage can fill up. Project imports are limited to 30 MB. Version 1 projects load with their original numeric settings. Edge blending and antialiasing can change their mesh.

The solid has a single height at each XY position, no undercuts and a flat underside. The shaped base requires one continuous filled span per vertical slice, extending to all four sides of the canvas. Crop the drawing to the outline. Use a rectangle for holes, islands and complex notches. The outline is sampled and subpixel features can disappear.

Quick, Standard and Fine use 128, 256 and 384 intervals on the long side. Carving and Precision use 1,600 and 3,200 intervals on export, with a 640-interval preview for responsiveness. The preview can miss fine features or underestimate peak thickness. High detail renders one layer at a time during export. Shaped bases and high detail use a compact mesh that skips redundant rows across flat areas and limits output to six million faces. Use a lower setting on devices with limited memory. Inspect the exported mesh and the CAM simulation separately.

## Website style and checks

Use the [TechEdu Commons Technical palette](https://andrewandrade.ca/tech-edu-resources/brand-assets.html), the website colour accessibility contract and the student tutorial style guide. Keep instructions near the relevant controls. Use written states and visible keyboard focus. Interface colours are independent of the imported artwork and simulated wood.

The editor is a separate static tool with one screen. Apply the Commons UX checks at 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844 and 320 × 568 to both the hosted layout and standalone HTML. Check keyboard navigation, readable labels, overflow, artwork selection, warnings, saved projects and STL export. Inspect the screen captures before publishing.

## Development

The static site serves `index.html` and its relative modules. From this directory, run `python3 -m http.server 8080` and open `http://localhost:8080/`. On Windows, use `python` if that is the installed Python 3 command.

- `app.js` handles interaction, history and project files. `art.js` contains Alpine lake and icons. `examples.js` builds the badge examples from `local1212.js` and `firefighters.js`. The Local 1212 emblem is separate from the software's MIT licence.
- `compare.js` calculates sampled cutter finishes. `compare-panel.js` manages the two views and shared section.
- `svg.js` rebuilds supported SVG geometry and renders per-region masks. `preview.js` draws the depth-buffered model and maps clicks to regions.
- `core.js` handles dimensions and rectangular grid export. `surface.js` estimates distances to antialiased boundaries, composes heights and builds compact closed solids.
- `layers.js` handles PNG stacks and full-resolution export.
- `patterns.js` creates 2D marks and SVG/DXF files. `pattern-panel.js` handles the dialog, preview and pattern settings.
- `vbit.js` computes model-space cutter contact and sampled residuals. `cam-panel.js` draws the study, handles inputs and exports analysis JSON.
- `depth.js` processes heightfields and reconstructs shape from light pairs. `map-io.js` reads and writes images and project data. `estimate.js` handles optional single-photo depth estimation.

Run `npm test` with Node 22 for geometry and binary mesh checks. Run `python3 build.py` after edits. Commit both generated files, `relief-workshop.html` and `source.zip`. The archive includes source, tests, documentation and the MIT licence. Add new source files to the build list.

For the optional browser test, install Python Playwright in a development environment, run `python3 -m playwright install chromium`, then run `python3 tests/workflow.py`. Set `BROWSER_CHANNEL=chrome` to use installed Chrome. The test checks the ZIP, serves a local Pages-style path and opens the offline file. It tests selection, transformed holes, overlay order, dimensions, project recovery, old projects, mobile layouts, external requests and the downloaded mesh. It does not contact CAMLab or operate hardware.

## Licence

Optional downloads have separate licences. [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) uses Apache 2.0 and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/blob/v1.22.0/LICENSE) uses MIT. Neither is bundled.

[MIT](LICENSE) covers the editor code. The unmodified Source Sans 3 variable font is © 2023 Adobe, with Reserved Font Name 'Source', and is distributed under the [SIL Open Font License 1.1](fonts/OFL-1.1.txt). The offline file embeds the font and its licence. The surrounding personal website keeps its existing licence. LayerCarve is independent of Sienci Labs.
