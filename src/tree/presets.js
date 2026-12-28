export const TREE_PRESETS = [
  {
    id: 'fangorn',
    name: 'Fangorn Ancient',
    tagline: '600-year mossy deep-wood patriarch',
    mood: 'fangorn',
    season: 'fangorn',
    params: {
      seed: 48271,
      age: 1.15,
      gnarl: 0.96,
      twist: 1.25,
      rootFlare: 1.24,
      spread: 1.18,
      droop: 0.28,
      boughCount: 6,
      deadwood: 0.42,
      leafDensity: 1.05,
      leafSize: 1.02,
      moss: 0.72,
      wind: 0.55
    }
  },
  {
    id: 'shire',
    name: 'Shire Party Oak',
    tagline: 'Broad sheltering hill-crest canopy',
    mood: 'shire',
    season: 'summer',
    params: {
      seed: 19374,
      age: 1.08,
      gnarl: 0.68,
      twist: 0.78,
      rootFlare: 1.02,
      spread: 1.34,
      droop: 0.16,
      boughCount: 7,
      deadwood: 0.18,
      leafDensity: 1.22,
      leafSize: 0.98,
      moss: 0.34,
      wind: 0.48
    }
  },
  {
    id: 'weathertop',
    name: 'Weathertop Sentinel',
    tagline: 'Wind-wracked crag oak with snags',
    mood: 'barrow',
    season: 'weathered',
    params: {
      seed: 73109,
      age: 1.05,
      gnarl: 1.36,
      twist: 1.85,
      rootFlare: 1.38,
      spread: 1.1,
      droop: 0.42,
      boughCount: 5,
      deadwood: 0.86,
      leafDensity: 0.58,
      leafSize: 0.92,
      moss: 0.45,
      wind: 1.05
    }
  },
  {
    id: 'lothlorien',
    name: 'Lothlórien Gold',
    tagline: 'Luminous autumn boughs & amber crown',
    mood: 'lothlorien',
    season: 'autumn',
    params: {
      seed: 60422,
      age: 1.12,
      gnarl: 0.74,
      twist: 0.95,
      rootFlare: 0.94,
      spread: 1.22,
      droop: 0.08,
      boughCount: 6,
      deadwood: 0.15,
      leafDensity: 1.14,
      leafSize: 1.08,
      moss: 0.25,
      wind: 0.62
    }
  },
  {
    id: 'mirkwood',
    name: 'Mirkwood Coiled',
    tagline: 'Twisted twilight limbs & clawing roots',
    mood: 'barrow',
    season: 'twilight',
    params: {
      seed: 91855,
      age: 1.24,
      gnarl: 1.42,
      twist: 1.95,
      rootFlare: 1.48,
      spread: 1.26,
      droop: 0.68,
      boughCount: 6,
      deadwood: 0.65,
      leafDensity: 0.82,
      leafSize: 1.04,
      moss: 0.86,
      wind: 0.35
    }
  }
];

export const SEASONS = [
  {
    id: 'fangorn',
    label: 'Fangorn',
    swatch: '#3a5a2c',
    baseColors: ['#243b1e', '#325126', '#46692f', '#5a7a34', '#2e4a27'],
    backlitColor: '#98ba47',
    groundLeafTint: '#4d3a24'
  },
  {
    id: 'summer',
    label: 'Shire Green',
    swatch: '#557d32',
    baseColors: ['#315423', '#426b2a', '#598233', '#6f963d', '#3a6128'],
    backlitColor: '#b7d450',
    groundLeafTint: '#594a29'
  },
  {
    id: 'autumn',
    label: 'Lothlórien',
    swatch: '#c8832b',
    baseColors: ['#8c3c18', '#b8621f', '#d98f2b', '#e6b23e', '#6f3217'],
    backlitColor: '#ffd45e',
    groundLeafTint: '#8b4d1e'
  },
  {
    id: 'weathered',
    label: 'Highland',
    swatch: '#6b7042',
    baseColors: ['#3d4728', '#525b31', '#6d703b', '#86783c', '#333b23'],
    backlitColor: '#b2ad56',
    groundLeafTint: '#594c34'
  },
  {
    id: 'twilight',
    label: 'Mirkwood',
    swatch: '#27433c',
    baseColors: ['#192b28', '#223a33', '#2e4c3f', '#3c5a46', '#1c312b'],
    backlitColor: '#6aa17b',
    groundLeafTint: '#2b3228'
  }
];

export const MOODS = [
  {
    id: 'shire',
    label: 'Golden Shire',
    skyTop: '#243a4d',
    skyMid: '#5f767c',
    skyHorizon: '#d8b484',
    fogColor: '#8d8774',
    fogDensity: 0.015,
    sunColor: '#ffe0a8',
    sunIntensity: 3.15,
    sunPos: [14, 15, 11],
    rimColor: '#ffbe6b',
    rimIntensity: 1.55,
    rimPos: [-12, 9, -13],
    hemiSky: '#98bdd6',
    hemiGround: '#2f291c',
    hemiIntensity: 0.85,
    moteColor: '#ffdfa0'
  },
  {
    id: 'fangorn',
    label: 'Fangorn Mist',
    skyTop: '#111d1c',
    skyMid: '#293e3a',
    skyHorizon: '#788e79',
    fogColor: '#3f5148',
    fogDensity: 0.02,
    sunColor: '#ffdfa4',
    sunIntensity: 3.4,
    sunPos: [13, 14, 9],
    rimColor: '#a8d6b2',
    rimIntensity: 1.75,
    rimPos: [-14, 10, -11],
    hemiSky: '#8bb0a4',
    hemiGround: '#1e2418',
    hemiIntensity: 0.9,
    moteColor: '#e5f4bd'
  },
  {
    id: 'lothlorien',
    label: 'Lothlórien',
    skyTop: '#1c2434',
    skyMid: '#4c515c',
    skyHorizon: '#d9a467',
    fogColor: '#695c4e',
    fogDensity: 0.019,
    sunColor: '#ffcf86',
    sunIntensity: 3.35,
    sunPos: [15, 12, 9],
    rimColor: '#ffe29c',
    rimIntensity: 1.9,
    rimPos: [-11, 8, -14],
    hemiSky: '#c7b59e',
    hemiGround: '#322216',
    hemiIntensity: 0.84,
    moteColor: '#ffe28f'
  },
  {
    id: 'barrow',
    label: 'Twilight',
    skyTop: '#0b121c',
    skyMid: '#1c2a3a',
    skyHorizon: '#4e5d6b',
    fogColor: '#25323e',
    fogDensity: 0.026,
    sunColor: '#bdd4f0',
    sunIntensity: 2.25,
    sunPos: [-12, 16, 11],
    rimColor: '#7eb2d9',
    rimIntensity: 1.7,
    rimPos: [13, 9, -12],
    hemiSky: '#5a7899',
    hemiGround: '#14171c',
    hemiIntensity: 0.78,
    moteColor: '#a8d3f0'
  }
];
