# Silvan — Ancient Oak Sculptor

An interactive Three.js 3D ancient oak sculptor designed to craft heroic, film-grade gnarled oak trees with layered 3D splines, deeply fluted buttress roots, realistic 3D oak leaf sprigs, and an iPhone-first touch interface.

**Live App:** https://silvan-oak-sculptor-70489222251.us-west2.run.app

## Highlights

- **Layered 3D Spline Architecture** (`src/tree/splineTube.js`, `src/tree/oakGenerator.js`)
  - Parallel-transport (rotation-minimizing) tube frames along 3D `CatmullRomCurve3` splines prevent twisting/pinching on heavily crooked oak limbs.
  - Sculpted **buttress root fluting**, **helical torsional bark twist**, **branch collar flaring**, **ancient trunk burls**, **sympodial crooked sub-branches**, **weathered deadwood snags**, and **ground-hugging surface roots**.
- **Interactive 3D Spline Sculpting & Layering** (`src/scene/sculptController.js`)
  - Toggle **Sculpt** mode to drag golden trunk, amber bough, and sage root control nodes directly in 3D space with touch-friendly hit targets.
  - Graft additional hero boughs, surface roots, or trunk burls on top of your existing oak with full undo support.
- **True 3D Oak Foliage & Custom Shaders** (`src/tree/foliageBuilder.js`, `src/tree/textures.js`, `src/tree/materials.js`)
  - Instanced 3D compound oak sprigs made of **7 curved, V-folded lobed oak leaves** arranged in golden-angle 3D spiral phyllotaxis (no aligned flat billboard planes).
  - Procedurally generated PBR bark and *Quercus* leaf textures, world-space upward bark moss shading, volumetric canopy-normal lighting, warm backlit subsurface translucency, and GPU wind animation.
- **Presets, Atmosphere & Export** (`src/tree/presets.js`, `src/scene/environment.js`, `src/scene/TreeStudio.js`)
  - 5 presets (*Fangorn Ancient*, *Shire Party Oak*, *Weathertop Sentinel*, *Lothlórien Gold*, *Mirkwood Coiled*), 4 lighting moods, 5 foliage palettes, binary **`.glb`** 3D export (with baked 3D leaf sprigs), and **`.png`** render capture.

## Local Development

```bash
npm install
npm run dev
```

### Production Build & Server

```bash
npm run build
npm start
```

The production server listens on `PORT` (default `8080`) and serves the compiled bundle from `dist/`.
