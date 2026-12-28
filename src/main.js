import './ui/styles.css';
import { TreeStudio } from './scene/TreeStudio.js';
import { MOODS, SEASONS, TREE_PRESETS } from './tree/presets.js';

const viewportEl = document.getElementById('viewport');
const presetSubtitleEl = document.getElementById('preset-subtitle');
const statSummaryEl = document.getElementById('stat-summary');
const controlDockEl = document.getElementById('control-dock');
const sheetToggleBtn = document.getElementById('btn-sheet-toggle');
const sculptToggleBtn = document.getElementById('btn-sculpt-toggle');
const sculptBannerEl = document.getElementById('sculpt-banner');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 2400);
}

const studio = new TreeStudio(viewportEl, {
  onStats: ({ boughs, roots, leafCount }) => {
    statSummaryEl.textContent = `${boughs} boughs · ${roots} roots · ${(leafCount / 1000).toFixed(1)}k 3D oak leaves`;
  },
  onSculptStateChange: (enabled) => {
    sculptToggleBtn.setAttribute('aria-pressed', String(enabled));
    sculptBannerEl.classList.toggle('hidden', !enabled);
  }
});

// =========================================================================
// COLLAPSIBLE BOTTOM GLASS SHEET (iPhone-First)
// =========================================================================
function setDockExpanded(expanded) {
  controlDockEl.classList.toggle('collapsed', !expanded);
  sheetToggleBtn.setAttribute('aria-expanded', String(expanded));
}

sheetToggleBtn.addEventListener('click', () => {
  const isCollapsed = controlDockEl.classList.contains('collapsed');
  setDockExpanded(isCollapsed);
});

// Swipe gesture on dock grabber/tabs for natural iPhone sheet feel
let touchStartY = null;
controlDockEl.addEventListener(
  'touchstart',
  (e) => {
    if (e.target.closest('.dock-body') && e.target.closest('.dock-body').scrollTop > 0) return;
    if (e.target.matches('input[type="range"]')) return;
    touchStartY = e.touches[0].clientY;
  },
  { passive: true }
);

controlDockEl.addEventListener(
  'touchend',
  (e) => {
    if (touchStartY === null) return;
    const dy = e.changedTouches[0].clientY - touchStartY;
    touchStartY = null;
    if (dy < -32) setDockExpanded(true);
    if (dy > 40) setDockExpanded(false);
  },
  { passive: true }
);

// Tabs switch panel AND expand the sheet if collapsed
const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
const tabPanels = Array.from(document.querySelectorAll('.tab-panel'));

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetTab = btn.dataset.tab;
    const wasActive = btn.classList.contains('active');
    const isCollapsed = controlDockEl.classList.contains('collapsed');

    if (wasActive && !isCollapsed) {
      setDockExpanded(false);
      return;
    }

    tabButtons.forEach((b) => {
      const active = b.dataset.tab === targetTab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    tabPanels.forEach((p) => {
      p.classList.toggle('active', p.dataset.panel === targetTab);
    });
    setDockExpanded(true);
  });
});

// =========================================================================
// POPULATE PRESETS, MOODS & SEASONS
// =========================================================================
const presetGridEl = document.getElementById('preset-grid');
const moodRowEl = document.getElementById('mood-row');
const seasonRowEl = document.getElementById('season-row');

function renderPresetButtons() {
  presetGridEl.innerHTML = '';
  TREE_PRESETS.forEach((preset) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-card' + (preset.id === studio.activePresetId ? ' active' : '');
    btn.innerHTML = `
      <span class="preset-card-title">${preset.name}</span>
      <span class="preset-card-sub">${preset.tagline}</span>
    `;
    btn.addEventListener('click', () => {
      const loaded = studio.loadPreset(preset.id);
      presetSubtitleEl.textContent = loaded.name;
      syncAllUI();
      showToast(`Sculpted ${loaded.name}`);
    });
    presetGridEl.appendChild(btn);
  });
}

function renderMoodButtons() {
  moodRowEl.innerHTML = '';
  MOODS.forEach((mood) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn' + (mood.id === studio.activeMoodId ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${mood.sunColor}"></span>${mood.label}`;
    btn.addEventListener('click', () => {
      studio.applyMood(mood.id);
      renderMoodButtons();
    });
    moodRowEl.appendChild(btn);
  });
}

function renderSeasonButtons() {
  seasonRowEl.innerHTML = '';
  SEASONS.forEach((season) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn' + (season.id === studio.activeSeasonId ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${season.swatch}"></span>${season.label}`;
    btn.addEventListener('click', () => {
      studio.applySeason(season.id, true);
      renderSeasonButtons();
    });
    seasonRowEl.appendChild(btn);
  });
}

// =========================================================================
// SLIDER BINDINGS
// =========================================================================
const SLIDER_DEFS = [
  { key: 'age', fmt: (v) => `${Math.round(v * 500)} yr` },
  { key: 'gnarl', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'twist', fmt: (v) => `${Math.round(v * 180)}°` },
  { key: 'rootFlare', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'spread', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'droop', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'boughCount', fmt: (v) => `${Math.round(v)}` },
  { key: 'deadwood', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'leafDensity', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'leafSize', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'moss', fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'wind', fmt: (v) => `${Math.round(v * 100)}%` }
];

const sliderInputs = {};
SLIDER_DEFS.forEach(({ key, fmt }) => {
  const input = document.getElementById(`ctrl-${key}`);
  const out = document.getElementById(`val-${key}`);
  if (!input || !out) return;
  sliderInputs[key] = { input, out, fmt };

  input.addEventListener('input', () => {
    const val = parseFloat(input.value);
    out.textContent = fmt(val);
    studio.updateParam(key, val);
  });
});

function syncAllUI() {
  renderPresetButtons();
  renderMoodButtons();
  renderSeasonButtons();
  SLIDER_DEFS.forEach(({ key, fmt }) => {
    const entry = sliderInputs[key];
    if (!entry) return;
    const val = studio.params[key];
    entry.input.value = String(val);
    entry.out.textContent = fmt(val);
  });
}

// =========================================================================
// TOP & SCULPT & EXPORT ACTIONS
// =========================================================================
function toggleSculpt() {
  const next = !studio.sculptController.enabled;
  studio.setSculptMode(next);
  if (next) {
    setDockExpanded(false);
    showToast('Sculpt Mode: drag golden spline nodes');
  }
}

sculptToggleBtn.addEventListener('click', toggleSculpt);
document.getElementById('btn-layer-sculpt').addEventListener('click', toggleSculpt);
document.getElementById('btn-sculpt-done').addEventListener('click', () => studio.setSculptMode(false));

document.getElementById('btn-randomize').addEventListener('click', () => {
  studio.randomizeSeed();
  showToast(`Grew new ancient oak (#${studio.params.seed})`);
});

document.getElementById('btn-reframe').addEventListener('click', () => {
  studio.frameTree();
});

document.getElementById('btn-add-bough').addEventListener('click', () => {
  studio.addBoughLayer();
  showToast('Layered new twisted hero bough');
});

document.getElementById('btn-add-root').addEventListener('click', () => {
  studio.addRootLayer();
  showToast('Layered new gnarled surface root');
});

document.getElementById('btn-add-burl').addEventListener('click', () => {
  studio.addBurlLayer();
  showToast('Layered ancient trunk burl');
});

document.getElementById('btn-undo-sculpt').addEventListener('click', () => {
  if (studio.undoSculpt()) {
    showToast('Undid last spline edit');
  } else {
    showToast('Nothing to undo');
  }
});

document.getElementById('btn-reset-sculpt').addEventListener('click', () => {
  studio.resetSculpt();
  showToast('Reset spline edits');
});

document.getElementById('btn-export-glb').addEventListener('click', async () => {
  showToast('Baking 3D oak mesh & leaves…');
  try {
    await studio.exportGLB();
    showToast('Downloaded .glb 3D model');
  } catch (err) {
    console.error(err);
    showToast('Could not export .glb');
  }
});

document.getElementById('btn-export-png').addEventListener('click', () => {
  studio.exportPNG();
  showToast('Saved render snapshot');
});

document.getElementById('btn-copy-recipe').addEventListener('click', async () => {
  const recipe = studio.getRecipeJSON();
  try {
    await navigator.clipboard.writeText(recipe);
    showToast('Copied tree recipe JSON');
  } catch {
    showToast(`Seed #${studio.params.seed} (${studio.activePresetId})`);
  }
});

const turntableLabel = document.getElementById('turntable-label');
document.getElementById('btn-toggle-turntable').addEventListener('click', () => {
  const next = !studio.turntable;
  studio.setTurntable(next);
  turntableLabel.textContent = `Turntable Orbit: ${next ? 'On' : 'Off'}`;
});

// Initial UI sync
syncAllUI();
