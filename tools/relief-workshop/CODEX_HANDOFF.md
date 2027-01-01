# Continue LayerCarve by TechEdu Commons

The default project is the 24-region Mississauga Firefighters Local 1212 SVG plaque in local1212.js. Preserve the original 1 mm photo relief at #photo, the transparent layers at #stack and the combined field at #heightmap. Keep Alpine lake, the scallop demonstration links and the recovery copy available.

The #compare study uses two independent sampled cutters on one rectangular design. Keep comparison settings transient, preserve the source STL and distinguish this educational view from the detailed #cam solver. Leave toolpaths and machine setup to separate CAM software.

Version 0.6.1 replaces the Make and pattern selectors with visual buttons. Keep the renders local and responsive. samples.js illustrates methods using the current artwork and does not compute toolpaths. Check the two direct downloads, all preview buttons, and keyboard navigation in both builds.

Version 0.6 adds the Make chooser after photo or SVG import. Keep the flat lithophane STL separate from relief export. Preserve older projects, the optional litho settings, and the pattern options for artwork density and constant diameter. The drilling CSV has the same origin as the DXF. Test the #litho, #hatch and #dots links. Keep the product named LayerCarve. For the LabVolt, the production 3D CAM workflow remains separate in FreeCAD. The local 1212 Surface experiment uses an STL adapter and an explicit V-bit cone, with simulated geometry only. No production postprocessing is validated.

Version 0.5 adds the optional #cam V-bit study for rectangular reliefs. Keep processing local, settings optional on older projects and the original STL independent of preview depth. The study exports model-space JSON only. The 6.35 mm, 60° sharp cutter and spacing are editable examples. The estimate cannot validate a machine setup. See README.md for grid limits and controls. Test both the Pages and offline versions with tests/workflow.py after rebuilding.

An independent sharp-tip check on one practice relief compared 1,889 contact heights to OpenCamLib in FreeCAD 0.21.2. The maximum difference was below 0.01 mm. Keep a live Python reference to the cutter during the batch calculation. These point checks do not validate a complete 3D CAM job or Mach3 output.

Version 0.4 adds a flat-stock pattern dialog at #patterns with locally generated SVG and DXF. Retain the optional pattern settings on existing project versions. Patterns are independent of the STL and contain no controller commands. Keep a separate CAM handoff. For the LabVolt 5600 with Mach3, use the HDPE practice blank, validate 2D geometry separately from the unresolved 3D surface workflow and verify the actual setup before generating runnable code. Preserve the existing CAMLab link for Sienci users.

Use the tagline “Turn layered artwork into 3D reliefs.” Preserve the existing public path, project format identifier and local storage key so earlier Relief Workshop projects and links keep working.

Version 0.3 adds heightmaps, brightness relief, four-light photometric stereo, optional single-photo depth estimation and a scallop demo at #scallop. Version 3 project files embed the editable map alongside optional SVG regions. Keep v1 and v2 readable. Preserve full offline use for all methods except the opt-in model download. Keep the model and runtime pinned and digest-checked, run inference locally and never upload artwork. See README.md for the practical limits and test instructions.

Work in `mrandrewandrade/mrandrewandrade.github.io`, under `tools/relief-workshop/`. The deployed URL is https://andrewandrade.ca/tools/relief-workshop/ .

Build an approachable open-source browser workflow for creating a 3D relief from SVG artwork and machining it on a Sienci CNC router. The existing editor imports filled SVG regions, assigns heights and flat/bevelled/rounded profiles, previews a sampled heightfield, saves project JSON, and exports a closed binary STL in millimetres. Fusion and ChatGPT hosting are not required.

Keep the app compatible with GitHub Pages: static HTML, CSS and JavaScript, with all user artwork processed locally. Preserve the MIT licence and downloadable source. Maintain `relief-workshop.html` as a standalone offline edition that opens directly in a browser. Run `python3 build.py` after source edits to regenerate that HTML and `source.zip`. Run `npm test` for geometry checks.

The agreed first milestone is a manual STL handoff to Sienci's CAMLab: https://camlab.sienci.com/ . Finish and validate the relief editor, then test one actual relief carving with Sienci. Keep stock, cutter selection, roughing, finishing, preview and G-code generation in CAMLab. gSender runs the resulting G-code. Do not build an integrated CAM interface before learning from the first cut. Do not invent machine-specific feeds, speeds, postprocessors or tool settings. Make unknown setup choices explicit.

Priorities: accurate SVG import and holes, clear region selection, useful 3D preview, recoverable project saving, closed STL export, explicit units, and responsive classroom-friendly controls. Add meaningful tests for geometry and file handoff. Preserve the personal website's content and publishing setup.

Never use an em dash (U+2014) in new prose, comments or generated files. Report implemented features, checks and remaining limitations honestly.
