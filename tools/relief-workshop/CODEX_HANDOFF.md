# Continue Relief Workshop

Work in `mrandrewandrade/mrandrewandrade.github.io`, under `tools/relief-workshop/`. The deployed URL is https://andrewandrade.ca/tools/relief-workshop/ .

Build an approachable open-source browser workflow for creating a 3D relief from SVG artwork and machining it on a Sienci CNC router. The existing editor imports filled SVG regions, assigns heights and flat/bevelled/rounded profiles, previews a sampled heightfield, saves project JSON, and exports a closed binary STL in millimetres. Fusion and ChatGPT hosting are not required.

Keep the app compatible with GitHub Pages: static HTML, CSS and JavaScript, with all user artwork processed locally. Preserve the MIT licence and downloadable source. Maintain `relief-workshop.html` as a standalone offline edition that opens directly in a browser. Run `python3 build.py` after source edits to regenerate that HTML and `source.zip`. Run `npm test` for geometry checks.

Next, inspect upstream Kiri:Moto's current documented frame API and licensing. Integrate upstream CNC/CAM functionality behind a simpler interface for stock, origin, cutter selection, roughing and finishing, simulation and G-code export. Reuse Kiri:Moto's machining engine rather than inventing cutter compensation or collision handling. Do not invent machine-specific feeds, speeds, postprocessors or tool settings. Make unknown setup choices explicit. Keep an STL handoff available if upstream integration is unavailable offline.

Priorities: accurate SVG import and holes, clear region selection, smooth 3D preview, recoverable project saving, cutter-aware preview through CAM, explicit units, and responsive classroom-friendly controls. Add meaningful tests for geometry and integration. Preserve the personal website's content and publishing setup.

Never use an em dash (U+2014) in new prose, comments or generated files. Report implemented features, checks and remaining limitations honestly.
