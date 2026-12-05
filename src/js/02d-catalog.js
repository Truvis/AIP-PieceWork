// 02d-catalog.js — the illustration catalogue: every variant of every family, the SAMPLES list built from
// them, and the curated 44 that the Illustrations tab shows (DRAWN).
//
// There are 250 illustrations: 25 families × 10 variants. Only 44 appear in the gallery; the rest stay
// in SAMPLES so that a saved puzzle using one of them still reopens. The id of an illustration is
// '<family>-<n>' and its seed is derived from the family id and position, so the order of variants
// within a family must never change and new ones may only be appended.
/* ───────────────────────── sample catalogue: 250 pictures ─────────────────────────
   The first 50 (variants 1–5 of the original ten families) must never change:
   saved puzzles name them by id and re-render them from the seed. New variants
   are appended (ids …-6 to …-10) and new families follow, so no existing id,
   seed or parameter moves. */

// Variants 6–10 of the original ten families (the loop below appends them after variants 1–5).
const MORE_VARIANTS = {
  // ridge-6 … ridge-10 (painted by genRidge)
  ridge: [
    { name: 'Glacier Bay', level: 'Medium', sky: ['#7aa6c9', '#bcd7ea', '#eef5f9'], sun: [0.74, 0.18, 4], glow: 'rgba(255,255,255,0.5)', disc: '#ffffff', far: '#cfe0ee', near: '#2b4257', layers: 6, top: 0.36, bottom: 0.7, ampFar: 0.3, ampNear: 0.1, mist: 0.4, mistColor: '#eef5f9', trees: 0.6, snow: true, lake: 0.72, water: '#3c5d78' },
    { name: 'Highland Moor', level: 'Medium', sky: ['#5f7a8c', '#a9b8bf', '#e6dcc6'], sun: [0.3, 0.3, 3.5], glow: 'rgba(255,240,210,0.5)', disc: '#fff4dc', far: '#9aa58f', near: '#3b4a2f', layers: 5, top: 0.46, bottom: 0.9, ampFar: 0.14, ampNear: 0.08, mist: 0.3, mistColor: '#e6e2d6', trees: 0.25 },
    { name: 'Red Rock Dusk', level: 'Easy', sky: ['#3b2a50', '#b5536b', '#f39b6d', '#ffd49a'], sun: [0.26, 0.42, 4], glow: 'rgba(255,190,140,0.65)', disc: '#ffe1b8', far: '#c9775a', near: '#4a1f1a', layers: 5, top: 0.42, bottom: 0.88, ampFar: 0.22, ampNear: 0.12, mesa: true, mist: 0.15, mistColor: '#f7c9a5', cacti: true },
    { name: 'Bamboo Hills', level: 'Hard', sky: ['#cfd8c6', '#eef0e4'], sun: [0.62, 0.24, 5], glow: 'rgba(255,255,240,0.45)', disc: '#fbfbf0', far: '#a9bea4', near: '#1f3d2a', layers: 7, top: 0.32, bottom: 0.92, ampFar: 0.2, ampNear: 0.12, mist: 0.75, mistColor: '#eef0e4', trees: 1, treeFrom: 0.5 },
    { name: 'Lavender Peaks', level: 'Medium', sky: ['#2d2452', '#6b5aa6', '#c7a4d8', '#f7d6e0'], sun: [0.7, 0.3, 3], glow: 'rgba(255,220,240,0.5)', disc: '#fff0f6', far: '#9d8ec4', near: '#2a1f45', layers: 6, top: 0.4, bottom: 0.86, ampFar: 0.28, ampNear: 0.1, mist: 0.4, mistColor: '#e8cfe6', snow: true, trees: 0.7 },
  ],
  // city-6 … city-10 (genSkyline)
  city: [
    { name: 'Dawn Over the River', level: 'Easy', sky: ['#3a4a7a', '#c98aa0', '#f7c59f', '#fde6c8'], sun: [0.7, 0.62], water: 0.74, far: '#7a6e8f', near: '#2b2a40', haze: '#f2b8a0', lit: 0.15, lights: ['#ffe2a6'], minH: 0.2, maxH: 0.5, waterTint: '#4a4060' },
    { name: 'Neon District', level: 'Expert', sky: ['#0a0614', '#1e0f33', '#36195a'], water: 0.76, far: '#24123d', near: '#0b0614', haze: '#7a3fb0', lit: 0.6, lights: ['#ff5fa2', '#36e2c6', '#ffd27a', '#a98bff'], minH: 0.22, maxH: 0.55, rain: true, signs: ['#ff2e88', '#00f0ff', '#ffe600', '#7cff4f'], waterTint: '#120a1f' },
    { name: 'Blue Hour', level: 'Hard', sky: ['#0f1e3d', '#27467a', '#5b7fb5'], stars: 0.5, water: 0.72, far: '#2b3f66', near: '#0d1426', haze: '#6f8fc4', lit: 0.5, lights: ['#ffd27a', '#ffe7b0'], minH: 0.18, maxH: 0.48, waterTint: '#0b1428' },
    { name: 'Golden Skyline', level: 'Medium', sky: ['#5a3a1a', '#c9762f', '#f2b65a', '#ffe2a0'], sun: [0.62, 0.55], water: 0.74, far: '#8a5a2f', near: '#3a2412', haze: '#ffcf7a', lit: 0.25, lights: ['#ffe2a6'], minH: 0.2, maxH: 0.48, bridge: '#2a180c', waterTint: '#4a2e14' },
    { name: 'Foggy Bridge', level: 'Hard', sky: ['#8f9aa5', '#bcc4cc', '#dfe3e6'], water: 0.72, far: '#a5aeb6', near: '#4f5a66', haze: '#e8ecef', lit: 0.2, lights: ['#ffd27a'], minH: 0.16, maxH: 0.42, bridge: '#8c3b2a', waterTint: '#6f7a85' },
  ],
  // glass-6 … glass-10 (genGlass)
  glass: [
    { name: 'Cathedral Blue', level: 'Medium', rose: true, palette: ['#0b3d91', '#1565c0', '#c62828', '#f9a825', '#1a237e', '#4fc3f7', '#2e7d32'], lead: '#141414' },
    { name: 'Spring Window', level: 'Easy', cells: 6, jit: 1, palette: ['#a8d5a2', '#f7d6e0', '#fff3b0', '#b8e0f6', '#e2c6f0', '#cdeac0', '#ffd6a5'], lead: '#3a3a3a', leadW: 0.08 },
    { name: 'Ember Glass', level: 'Medium', cells: 7, jit: 1, palette: ['#7f1d1d', '#b91c1c', '#f97316', '#fbbf24', '#451a03', '#ea580c', '#fde68a'], lead: '#1a1210', leadW: 0.08 },
    { name: 'Arctic Panes', level: 'Hard', cells: 6, jit: 0.7, manhattan: true, palette: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#f0f9ff', '#38bdf8', '#cbd5e1', '#ffffff'], lead: '#334155', leadW: 0.06 },
    { name: 'Garden Rose', level: 'Medium', rose: true, palette: ['#7b2d5b', '#2d6a4f', '#e9c46a', '#c2185b', '#40916c', '#f4a261', '#6a1b4d'], lead: '#1d1b1a' },
  ],
  // mandala-6 … mandala-10 (genMandala)
  mandala: [
    { name: 'Jade Lotus', level: 'Medium', bg: ['#0f3b2e', '#06231b'], palette: ['#52b788', '#d8f3dc', '#2d6a4f', '#ffd166', '#95d5b2', '#081c15'] },
    { name: 'Desert Sun', level: 'Easy', bg: ['#c2703d', '#7a3b1e'], palette: ['#ffd166', '#7a3b1e', '#f4a259', '#fefae0', '#bc4b51', '#5b8e7d'] },
    { name: 'Snow Crystal', level: 'Hard', bg: ['#eaf4fb', '#c9dff0'], palette: ['#1b3a5c', '#5fa8d3', '#ffffff', '#cae9ff', '#62b6cb', '#1b4965'] },
    { name: 'Berry Bloom', level: 'Medium', bg: ['#3c0d2e', '#1e0617'], palette: ['#c9184a', '#ff8fa3', '#590d22', '#ffccd5', '#a4133c', '#fff0f3'] },
    { name: 'Midnight Gold', level: 'Hard', bg: ['#14141f', '#05050a'], palette: ['#d4af37', '#1c1c2e', '#f2d675', '#3a3a5c', '#b8860b', '#fff5d6'] },
  ],
  // books-6 … books-10 (genBooks)
  books: [
    { name: 'Library Annex', level: 'Medium', wood: '#5a3b28', palette: ['#2f3e46', '#354f52', '#52796f', '#84a98c', '#6b2737', '#a3a380', '#3d405b'], bands: '#e2c27a', objects: ['globe', 'frame', 'plant'] },
    { name: 'Comic Shelf', level: 'Easy', wood: '#f1f1f1', palette: ['#e63946', '#ffbe0b', '#3a86ff', '#8338ec', '#06d6a0', '#fb5607', '#ff006e'], bands: '#111111', objects: ['blocks', 'frame'] },
    { name: 'Poetry Nook', level: 'Medium', wood: '#8a6a4f', palette: ['#e9d8a6', '#94d2bd', '#ee9b00', '#ca6702', '#bb3e03', '#005f73', '#ae2012'], bands: '#fefae0', objects: ['plant', 'jar', 'frame'] },
    { name: 'Science Stacks', level: 'Hard', wood: '#4a4e57', palette: ['#1d3557', '#457b9d', '#a8dadc', '#2b2d42', '#8d99ae', '#e63946', '#0b525b'], bands: '#d0d4da', objects: ['globe', 'jar'] },
    { name: 'Attic Archive', level: 'Hard', wood: '#6b5844', palette: ['#5e503f', '#a9927d', '#7f5539', '#b08968', '#3c2f2f', '#8c6d5c'], bands: '#c9b27a', objects: ['frame', 'jar', 'globe'] },
  ],
  // quilt-6 … quilt-10 (genQuilt)
  quilt: [
    { name: 'Patchwork Medley', level: 'Hard', block: 'mixed', blocks: 5, sashing: '#f7f3ea', corner: '#7b2d26', palette: ['#c1440e', '#f2a541', '#3b6064', '#87a878', '#e3c567', '#9a348e'], sky: '#fbf7ee', lights: ['#fbf7ee', '#f2e6c9', '#e9dcc0'], darks: ['#3b6064', '#7b2d26', '#5b3a29'] },
    { name: 'Indigo Geese', level: 'Medium', block: 'geese', blocks: 4, sashing: '#f4f1e8', corner: '#1b2a4a', palette: ['#1b2a4a', '#2e4a7d', '#4f6fa8', '#8fa9d6', '#0d1b2a'], sky: '#f4f1e8' },
    { name: 'Blush Log Cabin', level: 'Medium', block: 'logcabin', blocks: 4, sashing: '#fbf3ee', corner: '#b5838d', palette: ['#e5989b', '#b5838d', '#ffcdb2', '#6d6875'], lights: ['#fde2e4', '#fff1e6', '#f8edeb', '#fcd5ce'], darks: ['#b5838d', '#6d6875', '#e5989b', '#9d6b72'] },
    { name: 'Starry Ohio', level: 'Hard', block: 'ohio', blocks: 5, sashing: '#0d1b2a', corner: '#e0b84c', palette: ['#e0b84c', '#f2e6c9', '#3a5a80', '#c0392b', '#ffffff'], sky: '#1b263b' },
    { name: 'Citrus Nine Patch', level: 'Easy', block: 'ninepatch', blocks: 4, sashing: '#fffbea', corner: '#2a9d8f', palette: ['#ffd166', '#f77f00', '#fcbf49', '#90be6d', '#43aa8b', '#f94144'] },
  ],
  // marble-6 … marble-10 (genMarble)
  marble: [
    { name: 'Ocean Spot', level: 'Medium', stones: 8, warp: 0.035, ops: [], palette: ['#0b3954', '#087e8b', '#bfd7ea', '#ff5a5f', '#c81d25', '#f4f1de'], vein: '#f4f1de' },
    { name: 'Autumn Comb', level: 'Hard', stones: 9, warp: 0.02, ops: [{ t: 'cx', l: 0.4, a: 0.07 }, { t: 'cy', l: 0.04, a: 0.022 }], palette: ['#6b2c1a', '#c1440e', '#e09f3e', '#f2e3bc', '#335c67', '#9e2a2b'], vein: '#f6eedc' },
    { name: 'Rose Chevron', level: 'Medium', stones: 8, warp: 0.02, ops: [{ t: 'cy', l: 0.06, a: 0.02 }, { t: 'chev', l: 0.2, a: 0.06 }], palette: ['#6d2e46', '#e5989b', '#ffcdb2', '#b5838d', '#f8edeb'], vein: '#fff7f3' },
    { name: 'Emerald Bouquet', level: 'Hard', stones: 8, warp: 0.02, ops: [{ t: 'cx', l: 0.28, a: 0.05 }, { t: 'swirl', l: 0.2, a: 0.55 }], palette: ['#1b4332', '#2d6a4f', '#95d5b2', '#d8f3dc', '#b7094c', '#e9c46a'], vein: '#f1f7ee' },
    { name: 'Ink Stone', level: 'Expert', stones: 10, warp: 0.045, ops: [], palette: ['#1b1b1e', '#373a40', '#6c757d', '#adb5bd', '#2b2d42'], vein: '#e9ecef' },
  ],
  // map-6 … map-10 (genMap)
  map: [
    { name: 'Spice Islands', level: 'Medium', islands: 7, sea: 0.52, aged: true, title: 'The Spice Islands', ink: '#4a2c17', paper: '#f1e0bf', route: '#8b2e16', ramp: [[0, '#2f6f8f'], [0.42, '#4f8fb0'], [0.52, '#a9d6e5'], [0.525, '#efdcae'], [0.58, '#a3b86c'], [0.7, '#6b8f3a'], [0.85, '#8a6b3a']] },
    { name: 'Twin Isles', level: 'Easy', islands: 2, sea: 0.36, title: 'The Twin Isles', ink: '#1f2d3d', paper: '#f4f1e8', route: '#c0392b', ramp: [[0, '#2f6ea5'], [0.26, '#4f90c4'], [0.36, '#9fd0ea'], [0.365, '#e8d9a8'], [0.42, '#9cc48a'], [0.52, '#6fa36a'], [0.64, '#a68a64'], [0.76, '#f2f2f2']] },
    { name: 'Emerald Sound', level: 'Medium', islands: 8, sea: 0.54, title: 'Emerald Sound', ink: '#123c2c', paper: '#eef5ee', route: '#d97706', ramp: [[0, '#0e5a5a'], [0.45, '#1a8a7a'], [0.54, '#7fd1b9'], [0.545, '#e9e1b8'], [0.6, '#59a96a'], [0.75, '#2f7d4a'], [0.9, '#e8efe9']] },
    { name: 'Desert Coast', level: 'Hard', islands: 4, sea: 0.46, title: 'The Desert Coast', ink: '#3d2b1f', paper: '#f3e5c8', route: '#b5452b', ramp: [[0, '#1f5f8b'], [0.4, '#3a86b5'], [0.46, '#9ad1e8'], [0.465, '#f0d9a8'], [0.55, '#e2b878'], [0.7, '#c98e52'], [0.85, '#9a5b34']] },
    { name: 'Storm Sea Chart', level: 'Hard', islands: 6, sea: 0.5, aged: true, title: 'Chart of the Storm Sea', ink: '#1a1d24', paper: '#dcdcd4', route: '#7a1e1e', ramp: [[0, '#22303c'], [0.44, '#33475a'], [0.5, '#5a7088'], [0.505, '#b8b4a6'], [0.6, '#8a8a78'], [0.75, '#5c5c4c']] },
  ],
  // meadow-6 … meadow-10 (genMeadow)
  meadow: [
    { name: 'Daisy Hill', level: 'Easy', horizon: 0.45, sky: ['#79b8f2', '#dff0ff'], sun: [0.25, 0.14], clouds: 4, hillFar: '#a9cfa0', hillNear: '#5f9a4e', field: ['#7fb45a', '#3f6b2b'], grass: '#4f7f35', flowers: ['#ffffff', '#fffdf2', '#fff9e0'], density: 0.45 },
    { name: 'Bluebell Wood Edge', level: 'Hard', horizon: 0.4, sky: ['#a8c8e8', '#eaf3fb'], sun: [0.8, 0.2], clouds: 2, hillFar: '#7f9f74', hillNear: '#3e6a36', field: ['#5e8b45', '#2f5524'], grass: '#3f6b2b', flowers: ['#5b6fd6', '#7b88e0', '#4a5bc4', '#9aa3ea'], density: 0.6 },
    { name: 'Sunflower Valley', level: 'Medium', horizon: 0.42, sky: ['#3d8fd1', '#bfe0fa'], sun: [0.82, 0.12], clouds: 5, hillFar: '#9cbf8e', hillNear: '#5a8a3a', field: ['#5d8b3e', '#2f5a1e'], grass: '#3f6b2b', flowers: ['#ffc300', '#ffb000', '#ffd60a'], density: 0.2, kind: 'sunflower', big: 1.3 },
    { name: 'Tulip Sunset', level: 'Medium', horizon: 0.42, sky: ['#f4a261', '#f7c59f', '#fde8d0'], sun: [0.6, 0.34], clouds: 2, hillFar: '#c9a98a', hillNear: '#7a6a4f', field: ['#7a8f45', '#3d4f22'], rows: 16, rowColors: ['#ff006e', '#ffbe0b', '#fb5607', '#ff4d6d'], soil: '#556b2f', house: true },
    { name: 'Cornflower Field', level: 'Hard', horizon: 0.4, sky: ['#8ec5ff', '#e7f3ff'], sun: [0.5, 0.12], clouds: 6, hillFar: '#b7cfa0', hillNear: '#7a9a5c', field: ['#a8b860', '#6b7f35'], grass: '#6b7f35', flowers: ['#3a6ff7', '#5a8cff', '#2850c8', '#ffffff'], density: 0.55 },
  ],
  // challenge-6 … challenge-10 (genChallenge)
  challenge: [
    { name: 'Ocean Gradient', level: 'Expert', kind: 'twilight', corners: ['#0b3d91', '#76c7e8', '#04223f', '#2ec4b6'] },
    { name: 'Mint Gradient', level: 'Expert', kind: 'twilight', corners: ['#e8fff4', '#9be7c4', '#c6f0ff', '#3fb39b'] },
    { name: 'Jelly Beans', level: 'Expert', kind: 'candy', palette: ['#ff5d8f', '#ffd23f', '#3bceac', '#0ead69', '#ee4266', '#540d6e', '#ff9f1c', '#f5f5f5', '#9b5de5', '#00bbf9'] },
    { name: 'Star Field', level: 'Expert', kind: 'deepfield', tints: ['#1f6f8b', '#3a0ca3', '#4cc9f0'] },
    { name: 'Sprinkles', level: 'Expert', kind: 'confetti', palette: ['#ff8fab', '#ffc2d1', '#a0c4ff', '#9bf6ff', '#fdffb6', '#ffd6a5', '#bdb2ff'] },
  ],
};
// Append, leaving variants 1–5 where they are (their ids and seeds must not change).
for (const f of SAMPLE_FAMILIES) if (MORE_VARIANTS[f.id]) f.variants.push(...MORE_VARIANTS[f.id]);

// Bright palettes shared by several balloon and firework variants.
const BALLOON_BRIGHT = ['#e63946', '#f1faee', '#ffb703', '#219ebc', '#fb8500', '#8ecae6', '#2a9d8f', '#8338ec', '#ff006e'];
const FW_BRIGHT = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff', '#c77dff', '#ff9f1c'];

// The fifteen newer families (painters in 02b-scenes.js and 02c-patterns.js), ten variants each.
SAMPLE_FAMILIES.push(
  { id: 'balloons', name: 'Balloons', gen: genBalloons, variants: [
    { name: 'Dawn Launch', level: 'Easy', sky: ['#6d8fc7', '#c9b6d9', '#f9c9a8', '#ffe6c4'], sun: [0.78, 0.56], clouds: 3, hills: ['#a7b3b8', '#7f9378', '#506e48'], mist: 0.5, fields: ['#7ea25a', '#a9b860', '#5f8a45', '#c8b45e'], count: 9, balloons: BALLOON_BRIGHT },
    { name: 'Valley Drift', level: 'Medium', sky: ['#4f9bd9', '#a6d1f2', '#e4f2fb'], clouds: 5, hills: ['#a3c4a8', '#7aa36b', '#4f7d3e'], mist: 0.3, fields: ['#6f9b48', '#9cb85a', '#4f7a2e', '#c9c46a'], count: 14, balloons: ['#d62828', '#f77f00', '#fcbf49', '#eae2b7', '#003049', '#2a9d8f', '#e76f51'] },
    { name: 'Harvest Morning', level: 'Medium', sky: ['#86a8d6', '#e9d6b8', '#f7c08a'], sun: [0.2, 0.5], clouds: 2, hills: ['#c9a66b', '#a7853f', '#7a6230'], mist: 0.25, fields: ['#d9b44a', '#c49a2c', '#e8cf7a', '#a8873a'], count: 12, balloons: ['#9b2226', '#ae2012', '#bb3e03', '#ee9b00', '#e9d8a6', '#005f73', '#0a9396'] },
    { name: 'Sunset Ascent', level: 'Easy', sky: ['#3b2c5a', '#a4507a', '#f08a5d', '#ffd38a'], sun: [0.3, 0.6], clouds: 2, hills: ['#7a4f6e', '#4a3352', '#2c2036'], mist: 0.2, fields: ['#3d2b3f', '#4f3550', '#5a3e4a'], count: 8, balloons: ['#ffd166', '#ef476f', '#06d6a0', '#ffffff', '#118ab2', '#ff9f1c'] },
    { name: 'Morning Mist', level: 'Hard', sky: ['#c7d3dd', '#e8ecef'], clouds: 2, hills: ['#b9c7c6', '#93a8a1', '#6f8a7c'], mist: 0.85, fields: ['#8fa58a', '#a7b59a', '#7a9178'], count: 16, balloons: ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#f4f1de', '#e63946'] },
    { name: 'Desert Rally', level: 'Medium', sky: ['#3f88c5', '#93c5e8', '#f2e1c1'], sun: [0.85, 0.15], clouds: 1, hills: ['#e0b384', '#c98b55', '#a35f36'], fields: ['#d8a86b', '#c48f55', '#e5c08f'], count: 12, balloons: ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51', '#ffffff'] },
    { name: 'Lakeside Festival', level: 'Hard', sky: ['#5aa9e6', '#b8dcf5', '#eef7fd'], clouds: 4, hills: ['#8fb59a', '#5e8c62', '#386641'], mist: 0.2, fields: ['#6a994e', '#a7c957', '#386641', '#f2e8cf'], count: 22, balloons: BALLOON_BRIGHT },
    { name: 'Autumn Float', level: 'Medium', sky: ['#7fa8d1', '#cfe1ef'], clouds: 3, hills: ['#d08c4f', '#b0603a', '#7b3f2a'], mist: 0.3, fields: ['#c87a3a', '#e0a94f', '#8a5a2b', '#b5462f'], count: 11, balloons: ['#283d3b', '#197278', '#edddd4', '#c44536', '#772e25', '#f4a259'] },
    { name: 'Painted Sky', level: 'Expert', sky: ['#ffd1dc', '#e7d7ff', '#c9e4ff'], clouds: 4, hills: ['#c9d8c5', '#a3c4bc', '#7aa39a'], mist: 0.4, fields: ['#bfd8b8', '#e7f0dc', '#a3c4a8'], count: 30, balloons: ['#ff8fab', '#ffd166', '#90e0ef', '#b8f2e6', '#cdb4db', '#ffafcc', '#a2d2ff', '#f1faee'] },
    { name: 'Twilight Burners', level: 'Hard', sky: ['#141c3a', '#3e3f75', '#9b6b9e', '#f2a07b'], clouds: 2, hills: ['#4a4a6a', '#2c2c46', '#181828'], fields: ['#232338', '#2c2c46', '#1c1c2e'], count: 10, balloons: ['#ffd166', '#ef476f', '#ff9f1c', '#f8f9fa', '#06d6a0'] },
  ] },
  { id: 'lighthouse', name: 'Lighthouses', gen: genLighthouse, variants: [
    { name: 'North Point Light', level: 'Easy', horizon: 0.58, sky: ['#4a90c9', '#9cc9ea', '#e3f1fa'], sun: [0.82, 0.18], clouds: 3, far: '#7d9db0', sea: ['#3f88b5', '#1f5f8b', '#173f5f'], side: 'left', cliff: 0.66, rock: '#7b6a58', grass: '#6a9a4b', tower: 0.3, bands: 4 },
    { name: 'Storm Warning', level: 'Hard', horizon: 0.56, sky: ['#2e3640', '#56606b', '#7f8891'], clouds: 7, cloudColor: 'rgba(70,76,86,0.6)', far: '#3f4a52', sea: ['#3b4f5c', '#22313b', '#121c22'], waveLight: 'rgba(230,240,245,0.42)', side: 'right', cliff: 0.62, rock: '#4b4743', grass: '#4f6b3a', tower: 0.34, tower2: '#1f1f1f', bands: 3, gulls: 8, fog: 0.22 },
    { name: 'Harbor Beacon', level: 'Medium', horizon: 0.6, sky: ['#5c9fd6', '#b4d7f0', '#f1f8fd'], sun: [0.2, 0.2], clouds: 4, far: '#8aa6b6', sea: ['#3a8fb7', '#1d6a91', '#11486a'], side: 'right', cliff: 0.7, rock: '#6c6258', grass: '#7aa155', tower: 0.27, tower2: '#2e5e8e', spiral: true, bands: 4, roof: '#2e5e8e' },
    { name: 'Evening Watch', level: 'Medium', horizon: 0.58, sky: ['#2c2a4a', '#7c4b7a', '#e2856e', '#ffc988'], sun: [0.26, 0.55], sunGlow: '#ffb27a', disc: '#ffe0b0', clouds: 2, cloudColor: 'rgba(255,190,160,0.35)', far: '#5a3d55', sea: ['#6a4a63', '#3a2a44', '#1c1526'], waveLight: 'rgba(255,200,170,0.3)', side: 'right', cliff: 0.64, rock: '#3a2c30', grass: '#2f3f2a', tower: 0.3, gulls: 3 },
    { name: 'Fog Signal', level: 'Hard', horizon: 0.6, sky: ['#cfd6da', '#e8ecee'], clouds: 0, far: '#aab4b8', sea: ['#9fb0b8', '#7b8d96', '#5f717a'], side: 'left', cliff: 0.66, rock: '#6f6a64', grass: '#7c8f66', tower: 0.32, tower2: '#b03a2e', bands: 5, gulls: 2, fog: 0.55 },
    { name: 'Red Cliffs', level: 'Medium', horizon: 0.55, sky: ['#3d8fd1', '#9fd0f2', '#e9f5fc'], sun: [0.75, 0.15], clouds: 3, far: '#8fa1a8', sea: ['#3fb0c9', '#1f7ea1', '#145a78'], side: 'right', cliff: 0.6, rock: '#a4553a', grass: '#8a9a4b', tower: 0.28, bands: 3 },
    { name: 'Night Beam', level: 'Medium', night: true, horizon: 0.6, stars: 1.2, sky: ['#050a1a', '#0f1d3a', '#253a63'], clouds: 2, cloudColor: 'rgba(120,140,190,0.18)', far: '#0d1426', sea: ['#13213d', '#0a1428', '#050a14'], waveLight: 'rgba(180,200,255,0.25)', waveDark: 'rgba(0,0,0,0.35)', side: 'left', cliff: 0.66, rock: '#1c1f2a', grass: '#1a2a20', house: '#c8c2b5', roof: '#3a2420', tower: 0.31, tower1: '#d8d4cc', tower2: '#7a2820', cap: '#111111', gulls: 0 },
    { name: 'Summer Cape', level: 'Easy', horizon: 0.56, sky: ['#2f86d6', '#8cc8f2', '#e6f5fd'], sun: [0.15, 0.14], clouds: 5, far: '#86a9a0', sea: ['#2fa6c4', '#1a7ca3', '#0f5a7d'], side: 'left', cliff: 0.64, rock: '#8b7d6b', grass: '#6aa84f', tower: 0.29, tower2: '#1f4e8c', bands: 3, roof: '#1f4e8c' },
    { name: 'Winter Coast', level: 'Hard', horizon: 0.58, sky: ['#8ea3b8', '#c5d1dc', '#e6ecf1'], clouds: 4, cloudColor: 'rgba(240,244,248,0.55)', far: '#7c8a97', sea: ['#56687a', '#3b4a59', '#26313c'], side: 'right', cliff: 0.64, rock: '#5c6670', grass: '#e9eef2', tower: 0.31, gulls: 2, snow: 1.3 },
    { name: 'Golden Hour Light', level: 'Medium', horizon: 0.57, sky: ['#e8a95a', '#f5cf90', '#fbe7c2'], sun: [0.7, 0.5], sunGlow: '#ffd08a', clouds: 2, cloudColor: 'rgba(255,226,180,0.45)', far: '#a77b52', sea: ['#d49a5a', '#9a6a45', '#5a4436'], waveLight: 'rgba(255,230,180,0.4)', side: 'left', cliff: 0.65, rock: '#6b4a34', grass: '#8a8a3a', tower: 0.3, tower2: '#202020', spiral: true, bands: 4 },
  ] },
  { id: 'koi', name: 'Koi Ponds', gen: genKoi, variants: [
    { name: 'Koi Garden', level: 'Easy', water: [[0, '#0f3d3e'], [0.55, '#1d6b66'], [1, '#3a9a8c']], pebbles: true, fish: 7, koi: ['kohaku', 'sanke', 'ogon', 'orange'], pads: 6, pad: '#4f8a3c', flowers: 0.5, flower: '#f7b2c4' },
    { name: 'Lotus Season', level: 'Medium', water: [[0, '#123a35'], [0.5, '#22625a'], [1, '#4a9a8a']], fish: 6, koi: ['kohaku', 'showa', 'orange'], pads: 14, pad: '#5a9a45', flowers: 0.7, flower: '#f48fb1' },
    { name: 'Golden Ogon', level: 'Easy', water: [[0, '#0a2a33'], [0.5, '#16505e'], [1, '#2a7a8a']], pebbles: true, fish: 9, koi: ['ogon', 'ogon', 'orange', 'platinum'], pads: 4, pad: '#4f8a3c', flowers: 0.3, flower: '#ffffff' },
    { name: 'Moonlit Pond', level: 'Hard', night: true, water: [[0, '#06141f'], [0.6, '#0f2b3d'], [1, '#1d4a63']], fish: 8, koi: ['platinum', 'kohaku', 'ogon'], pads: 8, pad: '#2f5a3a', flowers: 0.35, flower: '#e8e0ff' },
    { name: 'Autumn Pond', level: 'Medium', water: [[0, '#1f2a1a'], [0.5, '#3a4a2a'], [1, '#5f6f3a']], pebbles: true, fish: 6, koi: ['kohaku', 'sanke', 'showa'], pads: 5, pad: '#6b7a35', flowers: 0, flower: '#ffffff', leaves: 70 },
    { name: 'Temple Pool', level: 'Medium', water: [[0, '#0c3b2f'], [0.5, '#1c6b55'], [1, '#3fa384']], pebbles: true, fish: 10, koi: ['kohaku', 'sanke', 'showa', 'ogon', 'orange'], pads: 6, pad: '#55913f', flowers: 0.4, flower: '#ffd6e0' },
    { name: 'Lily Crowd', level: 'Hard', water: [[0, '#14352c'], [0.5, '#245a4a'], [1, '#3f8a72']], fish: 5, koi: ['kohaku', 'ogon'], pads: 26, pad: '#4f9a3c', flowers: 0.45, flower: '#ffffff' },
    { name: 'Black Water', level: 'Expert', water: [[0, '#050807'], [0.6, '#0d1512'], [1, '#1a2621']], fish: 12, koi: ['showa', 'sanke', 'kohaku', 'platinum'], pads: 4, pad: '#2f4a2a', flowers: 0.2, flower: '#ffffff' },
    { name: 'Morning Light', level: 'Medium', water: [[0, '#1d5a5e'], [0.5, '#3a8a8a'], [1, '#7cc4b8']], pebbles: true, fish: 7, koi: ['kohaku', 'orange', 'platinum'], pads: 8, pad: '#6aa84f', flowers: 0.6, flower: '#fff3b0' },
    { name: 'Petal Drift', level: 'Hard', water: [[0, '#10323a'], [0.5, '#1f5a63'], [1, '#3f8a92']], fish: 8, koi: ['kohaku', 'sanke', 'ogon'], pads: 7, pad: '#4f8a3c', flowers: 0.5, flower: '#ffc2d1', leaves: 110, leafCols: ['#ffc2d1', '#ffb3c6', '#ffe5ec', '#f9a8c2'] },
  ] },
  { id: 'woods', name: 'Autumn Woods', gen: genWoods, variants: [
    { name: 'October Path', level: 'Easy', sky: ['#9cc3e4', '#e9f2f9'], ground: 0.56, far: '#c98a4b', groundCols: ['#a5683a', '#6e4325'], path: '#b89a72', trees: 26, trunk: '#4a3426', leaves: ['#d9622b', '#f2a93b', '#c0392b', '#e8c547'], rays: true, fallen: 1 },
    { name: 'Maple Lane', level: 'Medium', sky: ['#8fbfe8', '#e6f1fb'], ground: 0.55, far: '#b5553a', groundCols: ['#9a4a2a', '#5e2e1c'], path: '#a4886a', trees: 34, trunk: '#3f2c22', leaves: ['#c0392b', '#e74c3c', '#a93226', '#f39c12'], fallen: 1.4 },
    { name: 'Golden Birches', level: 'Medium', sky: ['#7fb3e0', '#dcecf8'], ground: 0.57, far: '#d9b44a', groundCols: ['#b89a3a', '#7a6524'], trees: 30, birch: true, trunk: '#d8d2c4', leaves: ['#f4d03f', '#f7dc6f', '#e9b64c', '#d4ac0d'], fallen: 1 },
    { name: 'Red Oak Hollow', level: 'Hard', sky: ['#c7d9e6', '#f2efe6'], ground: 0.54, far: '#8e3b2a', groundCols: ['#7a3420', '#4a1f14'], trees: 50, trunk: '#3a2418', leaves: ['#8e2b1e', '#b03a2e', '#7b241c', '#d35400'], fallen: 1.2 },
    { name: 'Misty Grove', level: 'Hard', sky: ['#d8d6cf', '#efeee9'], ground: 0.56, far: '#b8a99a', groundCols: ['#8a7058', '#5a4636'], trees: 36, trunk: '#4a3a30', leaves: ['#c27c4e', '#b8865b', '#9c6b4a', '#d1a36f'], fallen: 0.8, mist: 0.6 },
    { name: 'Late Afternoon', level: 'Medium', sky: ['#f5c27a', '#fde6b8'], ground: 0.56, far: '#d98a3a', groundCols: ['#b0602a', '#6e3a1c'], path: '#c9a06a', trees: 28, trunk: '#4a3020', leaves: ['#e67e22', '#f1c40f', '#d35400', '#c0392b'], rays: true, fallen: 1 },
    { name: 'Fallen Leaves', level: 'Expert', sky: ['#a9c9e4', '#eef5fb'], ground: 0.42, far: '#c26a3a', groundCols: ['#9a5028', '#5a2c16'], trees: 30, trunk: '#3f2a1e', leaves: ['#d9622b', '#f2a93b', '#c0392b', '#e8c547', '#8e2b1e'], fallen: 3 },
    { name: 'Aspen Gold', level: 'Medium', sky: ['#3d7cc9', '#a9d0f5'], ground: 0.58, far: '#e0b23a', groundCols: ['#a88a2a', '#6a561a'], trees: 34, birch: true, trunk: '#d8d2c4', leaves: ['#ffd54f', '#ffca28', '#ffb300', '#fff176'], fallen: 1.1 },
    { name: 'Rainy Woods', level: 'Hard', sky: ['#6b7680', '#a3abb2'], ground: 0.56, far: '#8a5a3a', groundCols: ['#5e3e28', '#3a2618'], path: '#7a6a58', trees: 32, trunk: '#2e2018', leaves: ['#a0522d', '#b5651d', '#8b4513', '#cd853f'], fallen: 1.3, mist: 0.3, rain: true },
    { name: 'First Frost', level: 'Hard', sky: ['#b7cde0', '#eef4f9'], ground: 0.56, far: '#b06a4a', groundCols: ['#9fa6a0', '#6c736d'], trees: 30, trunk: '#3f3028', leaves: ['#b5452b', '#d4893c', '#8a3324', '#e3b04b'], fallen: 0.9, frost: true },
  ] },
  { id: 'reef', name: 'Coral Reefs', gen: genReef, variants: [
    { name: 'Shallow Reef', level: 'Easy', water: ['#5fd0e8', '#1f9bc2', '#0f6a8f'], rays: 0.25, backReef: '#2c7f8f', sand: ['#e8d9a8', '#cdb882'], coral: 26, corals: ['#ff6f61', '#ffb347', '#f06292', '#ba68c8', '#ffd54f'], schools: 4, fish: ['#ffd23f', '#3a86ff', '#ff006e', '#fb5607'] },
    { name: 'Clownfish Corner', level: 'Easy', water: ['#4cc3e0', '#1a8fb8', '#0c5e85'], rays: 0.22, backReef: '#24708a', sand: ['#f0e2b6', '#d4c08c'], coral: 22, corals: ['#e85d75', '#c77dff', '#ff9e00', '#f4a6c0'], schools: 5, fish: ['#ff7b00', '#ff8800', '#ffffff'] },
    { name: 'Deep Blue', level: 'Hard', water: ['#1d4e89', '#0b2a52', '#04152b'], rays: 0.12, backReef: '#123a5c', sand: ['#4a5a70', '#2a3446'], coral: 18, corals: ['#5e60ce', '#48bfe3', '#7400b8', '#64dfdf'], schools: 6, fish: ['#caf0f8', '#90e0ef', '#ffd166'] },
    { name: 'Sunlit Shoal', level: 'Medium', water: ['#7ae0ef', '#2cb3d4', '#127fa5'], rays: 0.3, backReef: '#3a8f9a', sand: ['#f2e3b8', '#d8c48f'], coral: 20, corals: ['#ff8fab', '#ffd166', '#f4a261', '#9d4edd'], schools: 9, fish: ['#ffffff', '#ffd23f', '#3a86ff'] },
    { name: 'Purple Garden', level: 'Medium', water: ['#4aa8d8', '#1d6fa5', '#0d4470'], rays: 0.18, backReef: '#2a5f86', sand: ['#d8cfe8', '#b5a8c8'], coral: 30, corals: ['#9d4edd', '#c77dff', '#e0aaff', '#7b2cbf', '#ff6fb5'], schools: 4, fish: ['#ffd166', '#06d6a0', '#ff9f1c'] },
    { name: 'Kelp Edge', level: 'Hard', water: ['#3f9a9a', '#1d6a6f', '#0d3f45'], rays: 0.18, backReef: '#245a52', sand: ['#c9c09a', '#a89c74'], coral: 14, corals: ['#e76f51', '#f4a261', '#e9c46a'], schools: 5, fish: ['#e9c46a', '#f1faee', '#ff7b54'], kelp: 26, kelpCol: '#5a7f2a' },
    { name: 'Night Dive', level: 'Expert', night: true, water: ['#0a1a33', '#050d1d', '#02060f'], rays: 0.04, backReef: '#071226', sand: ['#141c2e', '#0a101c'], coral: 28, corals: ['#7cfc00', '#00ffd0', '#ff4fd8', '#ffd000'], schools: 3, fish: ['#9ae6ff', '#e0aaff'], jelly: 5 },
    { name: 'Turtle Pass', level: 'Medium', water: ['#5cc8e0', '#2391b8', '#0f5f85'], rays: 0.22, backReef: '#2a7a8a', sand: ['#ead9a6', '#ccb87e'], coral: 18, corals: ['#ff6f61', '#ffb347', '#f06292', '#ffd54f'], schools: 3, fish: ['#ffd23f', '#3a86ff'], turtle: true },
    { name: 'Rainbow Reef', level: 'Hard', water: ['#49c6e5', '#1a8fbf', '#0b5a88'], rays: 0.2, backReef: '#257a92', sand: ['#eedfb0', '#d2be88'], coral: 42, corals: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff7eb6'], schools: 10, fish: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ffffff'] },
    { name: 'Lagoon', level: 'Easy', water: ['#9ef0f0', '#4cc9d6', '#1f8fa8'], rays: 0.3, backReef: '#4aa8b0', sand: ['#fbf1cf', '#e7d7a6'], coral: 14, corals: ['#ff8fab', '#ffd166', '#f4a261'], schools: 4, fish: ['#3a86ff', '#ffd23f', '#ffffff'] },
  ] },
  { id: 'village', name: 'Seaside Villages', gen: genVillage, variants: [
    { name: 'Harbor Town', level: 'Easy', sky: ['#5ba4e0', '#bfe0f7'], sun: [0.85, 0.12], clouds: 3, sea: 0.78, seaCols: ['#2a8fbf', '#16577d'], hill: '#8a9a5b', walls: ['#f2e8d5', '#e9c46a', '#f4a261', '#e76f51', '#f1faee'], roofs: ['tile', 'tile', 'flat'], tile: '#b5532f', shutters: ['#2a9d8f', '#264653', '#3d5a80'], flowers: ['#e5383b', '#ff8fab', '#ffffff'], boats: 8 },
    { name: 'White & Blue Isle', level: 'Medium', sky: ['#3f8fe0', '#a9d4f7'], sun: [0.15, 0.12], clouds: 2, sea: 0.8, seaCols: ['#1f7fd1', '#0b4a8c'], hill: '#c9b48a', walls: ['#ffffff', '#f8f9fa', '#f1f3f5'], roofs: ['flat', 'flat', 'dome'], dome: '#1f5fbf', shutters: ['#1f5fbf', '#2b7bd6'], flowers: ['#d63384', '#f783ac'], boats: 6 },
    { name: 'Terracotta Hill', level: 'Medium', sky: ['#6fb0e6', '#d2e9f9'], clouds: 4, sea: 0.8, seaCols: ['#3a8fb0', '#1d5a78'], hill: '#9a8650', walls: ['#e9c9a3', '#d9a77a', '#f0dcc0', '#c98f63'], roofs: ['tile'], tile: '#a6462b', shutters: ['#5a7a3a', '#3d5a40', '#7a4a2a'], flowers: ['#e5383b', '#ffb703'], boats: 5 },
    { name: 'Pastel Port', level: 'Easy', sky: ['#7cc0ef', '#d9eefb'], sun: [0.75, 0.1], clouds: 3, sea: 0.77, seaCols: ['#3aa0c8', '#1b6a90'], hill: '#9fb56a', walls: ['#ffd6e0', '#c1e1c1', '#fef3c7', '#bde0fe', '#e2cfea'], roofs: ['tile', 'flat'], tile: '#c0613a', shutters: ['#3d5a80', '#2a9d8f'], flowers: ['#ff8fab', '#ffffff'], boats: 10 },
    { name: 'Evening Lights', level: 'Hard', dusk: true, sky: ['#1d2340', '#5b4a78', '#d9826b'], clouds: 2, sea: 0.78, seaCols: ['#3b3a5c', '#1a1a2e'], hill: '#4a4a3a', walls: ['#c9b8a6', '#b09a86', '#d6c4b0', '#a38f7a'], roofs: ['tile', 'flat'], tile: '#6e3a2a', shutters: ['#2a3a4a', '#3a2a2a'], boats: 7 },
    { name: 'Market Hill', level: 'Hard', sky: ['#88bde8', '#e0f0fb'], clouds: 3, sea: 0.82, seaCols: ['#3a8fb0', '#1d5a78'], hill: '#8f9a5a', slope: 0.12, walls: ['#f2e8d5', '#e9c46a', '#f4a261', '#d9a77a', '#ffffff', '#c1e1c1'], roofs: ['tile', 'tile', 'flat', 'dome'], tile: '#b5532f', dome: '#3a7a5a', shutters: ['#2a9d8f', '#264653', '#bc4749'], flowers: ['#e5383b', '#ff8fab', '#ffb703'], boats: 5 },
    { name: 'Fishing Village', level: 'Medium', sky: ['#9fb9cf', '#dfe8ef'], clouds: 5, sea: 0.74, seaCols: ['#4a7f99', '#284e63'], hill: '#7a8a5a', walls: ['#d9d2c5', '#8fa3b0', '#c97d60', '#e0c48c', '#f4f1ea'], roofs: ['tile', 'flat'], tile: '#6e4a3a', shutters: ['#3d5a80', '#7a2e22'], boats: 16 },
    { name: 'Lemon Coast', level: 'Medium', sky: ['#4aa3e8', '#bfe2fa'], sun: [0.8, 0.14], clouds: 2, sea: 0.8, seaCols: ['#1f9bd1', '#0d5f8c'], hill: '#7a9a3a', walls: ['#fff3b0', '#ffe066', '#ffd43b', '#fcc419', '#ffffff'], roofs: ['tile', 'tile', 'flat'], tile: '#c05a2a', shutters: ['#2b8a3e', '#1971c2'], flowers: ['#fab005', '#e8590c', '#ffffff'], boats: 7 },
    { name: 'Cliff Houses', level: 'Hard', sky: ['#5c9ee0', '#cfe6f8'], clouds: 3, sea: 0.72, seaCols: ['#2a7fb0', '#0f4a70'], hill: '#9a8a6a', slope: -0.14, walls: ['#ffffff', '#f2e8d5', '#e9ecef', '#ffe8cc'], roofs: ['flat', 'dome', 'tile'], tile: '#a6462b', dome: '#1f5fbf', shutters: ['#1f5fbf', '#2a9d8f', '#c92a2a'], flowers: ['#d63384', '#ffffff'], boats: 6 },
    { name: 'Rainy Harbor', level: 'Expert', sky: ['#5d6a78', '#8995a1'], clouds: 6, sea: 0.76, seaCols: ['#4a5866', '#2b3540'], hill: '#5a6650', walls: ['#c9c2b6', '#9aa6b0', '#b08a70', '#d6cdb0'], roofs: ['tile', 'flat'], tile: '#5e3a2e', shutters: ['#2f3e4a', '#4a2f2f'], boats: 9, rain: true },
  ] },
  { id: 'planets', name: 'Planets', gen: genPlanets, variants: [
    { name: 'Ringed Giant', level: 'Easy', space: ['#03040c', '#0a0f2a', '#141a3d'], nebula: ['#5a2d82', '#1f6f8b'], nebulaK: 0.55, planets: [{ x: 0.45, y: 0.54, r: 0.28, pal: ['#e8c58f', '#d9a066', '#c98c55', '#f2dcb3', '#b07a4a', '#e0b47a'], ring: ['rgba(235,215,175,0.75)', 'rgba(200,175,135,0.55)', 'rgba(245,230,200,0.6)', 'rgba(180,150,110,0.45)'], tilt: -0.32, atmo: '#ffd9a0' }, { x: 0.86, y: 0.2, r: 0.05, kind: 'rock', pal: ['#5c5c5c', '#8a8a8a', '#bdbdbd', '#e0e0e0'] }] },
    { name: 'Twin Moons', level: 'Medium', space: ['#02030a', '#0a1028', '#1a1440'], nebula: ['#3a0ca3', '#4895ef'], nebulaK: 0.5, planets: [{ x: 0.18, y: 0.9, r: 0.45, pal: ['#3a6ea5', '#5b8fc7', '#a8c8e8', '#2c4f7c', '#7fa8d4'], atmo: '#8fb8ff' }, { x: 0.66, y: 0.3, r: 0.08, kind: 'rock', pal: ['#6e6a64', '#a39e95', '#d6d0c4'] }, { x: 0.82, y: 0.52, r: 0.045, kind: 'rock', pal: ['#7a5a46', '#a87d5e', '#d4b08c'] }] },
    { name: 'Ice World', level: 'Medium', space: ['#020611', '#081a33', '#0d2a4a'], nebula: ['#1b998b', '#3a86ff'], nebulaK: 0.45, light: [-0.7, -0.3], planets: [{ x: 0.55, y: 0.52, r: 0.33, kind: 'rock', pal: ['#7fb0d0', '#9fc6e0', '#cfe6f5', '#ffffff', '#e6f4fb'], atmo: '#cfe9ff' }, { x: 0.15, y: 0.25, r: 0.04, kind: 'rock', pal: ['#555555', '#888888', '#bbbbbb'] }] },
    { name: 'Red Desert Planet', level: 'Easy', space: ['#08030a', '#1a0a1e', '#2a1030'], nebula: ['#9d0208', '#e85d04'], nebulaK: 0.28, planets: [{ x: 0.5, y: 0.56, r: 0.34, kind: 'rock', pal: ['#7a2e14', '#9c4a2a', '#b5532f', '#d9824f', '#f0b27a'], atmo: '#ff9a6a' }, { x: 0.84, y: 0.18, r: 0.035, kind: 'rock', pal: ['#5a4a40', '#8a7a6a', '#b0a090'] }] },
    { name: 'Comet Pass', level: 'Hard', space: ['#01020a', '#070b22', '#0f1636'], nebula: ['#7209b7', '#4361ee'], nebulaK: 0.6, comet: [0.18, 0.7], planets: [{ x: 0.76, y: 0.32, r: 0.13, pal: ['#4cc9f0', '#4895ef', '#3f37c9', '#a0e7ff'], ring: ['rgba(200,230,255,0.55)', 'rgba(150,190,240,0.4)'], tilt: 0.35, atmo: '#90e0ef' }, { x: 0.14, y: 0.2, r: 0.05, kind: 'rock', pal: ['#6b6b6b', '#9a9a9a', '#cfcfcf'] }] },
    { name: 'Asteroid Belt', level: 'Hard', space: ['#030308', '#0c0c1c', '#181830'], nebula: ['#6a4c93', '#1982c4'], nebulaK: 0.4, belt: true, planets: [{ x: 0.5, y: 0.4, r: 0.2, pal: ['#f4a261', '#e76f51', '#e9c46a', '#d68c45', '#f6bd60'], atmo: '#ffc38a' }] },
    { name: 'Nebula Nursery', level: 'Expert', space: ['#050210', '#100828', '#1c0c3a'], nebula: ['#c0587e', '#3a86ff'], nebulaK: 1.3, planets: [{ x: 0.8, y: 0.78, r: 0.07, kind: 'rock', pal: ['#3a3a4a', '#6a6a7a', '#9a9aaa'] }, { x: 0.2, y: 0.3, r: 0.03, kind: 'rock', pal: ['#5a4a4a', '#8a7a7a', '#baaaaa'] }] },
    { name: 'Blue Marble', level: 'Medium', space: ['#010208', '#050a1c', '#0a1430'], nebula: ['#14213d', '#1d3557'], nebulaK: 0.3, light: [-0.5, -0.55], planets: [{ x: 0.5, y: 0.56, r: 0.36, kind: 'rock', pal: ['#0b3d91', '#1565c0', '#1e88e5', '#2e7d32', '#9e9d24', '#d7ccc8', '#ffffff'], atmo: '#7fc8ff' }, { x: 0.86, y: 0.18, r: 0.06, kind: 'rock', pal: ['#6e6e6e', '#a5a5a5', '#d9d9d9'] }] },
    { name: 'Eclipse', level: 'Hard', space: ['#010103', '#06060f', '#0e0e22'], nebula: ['#7a3e00', '#3a0ca3'], nebulaK: 0.35, eclipse: true, planets: [{ x: 0.14, y: 0.82, r: 0.06, kind: 'rock', pal: ['#4a4a5a', '#7a7a8a', '#aaaaba'] }] },
    { name: 'Outer Rim', level: 'Expert', space: ['#020207', '#08081a', '#12122c'], nebula: ['#2a9d8f', '#e76f51'], nebulaK: 0.7, planets: [{ x: 0.22, y: 0.35, r: 0.11, pal: ['#b5838d', '#e5989b', '#ffb4a2', '#6d6875'], atmo: '#ffcdb2' }, { x: 0.7, y: 0.62, r: 0.16, pal: ['#2a9d8f', '#264653', '#8ab17d', '#e9c46a'], ring: ['rgba(233,196,106,0.6)', 'rgba(244,162,97,0.45)'], tilt: -0.2, atmo: '#8ab17d' }, { x: 0.85, y: 0.2, r: 0.045, kind: 'rock', pal: ['#5a5a5a', '#8a8a8a', '#bababa'] }, { x: 0.45, y: 0.85, r: 0.035, kind: 'rock', pal: ['#6a4a3a', '#9a7a6a', '#caaa9a'] }, { x: 0.1, y: 0.75, r: 0.025, kind: 'rock', pal: ['#4a5a6a', '#7a8a9a', '#aabaca'] }] },
  ] },
  { id: 'fireworks', name: 'Fireworks', gen: genFireworks, variants: [
    { name: "New Year's Harbor", level: 'Medium', sky: ['#03040c', '#0c1430', '#1c2a52'], water: 0.72, bursts: 7, colors: FW_BRIGHT, types: ['peony', 'chrysanthemum', 'willow', 'ring'], city: true, silhouette: '#05070d', waterTint: '#060a16' },
    { name: 'Summer Night', level: 'Easy', sky: ['#060a1c', '#141f42', '#2a3566'], water: 0.74, bursts: 5, colors: ['#ff9f1c', '#ffbf69', '#ef476f', '#ffffff'], types: ['peony', 'chrysanthemum'], silhouette: '#04060c', waterTint: '#070b18' },
    { name: 'Festival Finale', level: 'Hard', sky: ['#04030c', '#120c2a', '#24184a'], water: 0.75, bursts: 14, colors: FW_BRIGHT, types: ['peony', 'chrysanthemum', 'willow', 'ring', 'palm', 'crackle'], city: true, silhouette: '#040309', waterTint: '#080614' },
    { name: 'Golden Willows', level: 'Medium', sky: ['#05040a', '#141020', '#241a30'], water: 0.74, bursts: 6, colors: ['#ffd27a', '#ffb347', '#fff1c1'], types: ['willow', 'willow', 'palm'], silhouette: '#030206', waterTint: '#0a0810' },
    { name: 'River Celebration', level: 'Medium', sky: ['#030712', '#0b1a33', '#1a2f55'], water: 0.7, bursts: 8, colors: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ffffff'], types: ['peony', 'chrysanthemum', 'ring'], city: true, silhouette: '#04070e', lanterns: 22, waterTint: '#050b18' },
    { name: 'Midnight Rings', level: 'Hard', sky: ['#02030a', '#08102a', '#121c44'], water: 0.74, bursts: 9, colors: ['#4cc9f0', '#f72585', '#b5179e', '#ffffff', '#7209b7'], types: ['ring', 'ring', 'peony'], silhouette: '#02040a', waterTint: '#040814' },
    { name: 'Lantern Bay', level: 'Medium', sky: ['#050816', '#13183a', '#2b2350'], water: 0.72, bursts: 4, colors: ['#ffd166', '#ff9f1c', '#ef476f'], types: ['peony', 'willow'], silhouette: '#03040a', lanterns: 44, waterTint: '#0a0a1a' },
    { name: 'Hilltop Show', level: 'Easy', sky: ['#070b1e', '#17224a', '#2f3d75'], water: 0.8, bursts: 5, colors: ['#ef476f', '#ffd166', '#06d6a0', '#ffffff'], types: ['chrysanthemum', 'peony', 'palm'], silhouette: '#05070f', waterTint: '#0a0f22' },
    { name: 'Rainbow Burst', level: 'Hard', sky: ['#030308', '#0e0e24', '#1e1e40'], water: 0.74, bursts: 11, colors: ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff7eb6'], types: ['peony', 'chrysanthemum', 'ring', 'crackle'], city: true, silhouette: '#030309', waterTint: '#06061a' },
    { name: 'Quiet Sparkles', level: 'Expert', sky: ['#02020a', '#0a0a1e', '#16162e'], water: 0.76, bursts: 10, colors: ['#fff1c1', '#e0e7ff', '#ffd6e0', '#d8f3dc'], types: ['crackle', 'crackle', 'peony', 'willow'], silhouette: '#020208', waterTint: '#05050f' },
  ] },
  { id: 'tiles', name: 'Tilework', gen: genTiles, variants: [
    { name: 'Fez Courtyard', level: 'Medium', kind: 'star8', cells: 6, palette: ['#1d5c8c', '#f2e6cf', '#e3b448', '#c0392b', '#2e8b57'], ground: '#f2e6cf', strap: '#f7f1e3', line: '#2a2522' },
    { name: 'Alhambra Blue', level: 'Hard', kind: 'star8', cells: 8, palette: ['#0f4c81', '#e9e4d4', '#2a7ab0', '#d4a017', '#13315c'], ground: '#e9e4d4', strap: '#f5f1e6', line: '#1b2430' },
    { name: 'Emerald Star', level: 'Medium', kind: 'star8', cells: 5, palette: ['#1b6b4a', '#f4ecd8', '#d9b44a', '#0f3d2e', '#c0392b'], ground: '#f4ecd8', strap: '#fbf6ea', line: '#1d2a22' },
    { name: 'Saffron Tiles', level: 'Easy', kind: 'quatrefoil', cells: 5, palette: ['#e9a23b', '#d1495b', '#f4d58d', '#2d6a8a'], ground: '#f6ecd6', strap: '#fffaf0', line: '#3a2a1a' },
    { name: 'Andalusian Night', level: 'Hard', kind: 'star8', cells: 7, palette: ['#1d3557', '#0b132b', '#3a506b', '#e0b84c', '#c0392b'], ground: '#0b132b', strap: '#e9dcc0', line: '#05080f' },
    { name: 'Ocean Zellige', level: 'Medium', kind: 'hex', cells: 6, palette: ['#1b6ca8', '#2f9ec4', '#83c5be', '#f2e8cf', '#0b3c5d'], ground: '#f2e8cf', strap: '#fbf6ec', line: '#163042' },
    { name: 'Sunset Mosaic', level: 'Medium', kind: 'hex', cells: 6, palette: ['#e76f51', '#f4a261', '#e9c46a', '#fdf0d5', '#264653'], ground: '#fdf0d5', strap: '#fffaf0', line: '#3a2418' },
    { name: 'Garden Quatrefoil', level: 'Easy', kind: 'quatrefoil', cells: 5, palette: ['#4f772d', '#90a955', '#31572c', '#ecf39e'], ground: '#f4f1e1', strap: '#fffdf2', line: '#1f2a14' },
    { name: 'Hexagram Hall', level: 'Expert', kind: 'hex', cells: 10, palette: ['#7b2d26', '#c1440e', '#e3c567', '#f6efe0', '#1f3a5f'], ground: '#f6efe0', strap: '#fffaf0', line: '#2a1a12' },
    { name: 'Marrakesh Gate', level: 'Hard', kind: 'star8', cells: 7, palette: ['#9b2226', '#f2e6cf', '#2a7a5a', '#e9c46a', '#14213d'], ground: '#f2e6cf', strap: '#faf4e6', line: '#2a1814' },
  ] },
  { id: 'tartan', name: 'Tartans', gen: genTartan, variants: [
    { name: 'Highland Red', level: 'Medium', threads: 300, palette: ['#b3202a', '#14213d', '#0b0b0b', '#f2c230', '#f4f1ea', '#1e5631'], sett: [[0, 28], [1, 8], [0, 4], [2, 14], [4, 2], [2, 2], [3, 2], [2, 2], [0, 14], [5, 10], [0, 4]] },
    { name: 'Glen Green', level: 'Medium', threads: 280, palette: ['#1e4d2b', '#0d2338', '#8b1a1a', '#d9c27a', '#0a0a0a'], sett: [[0, 26], [4, 4], [0, 4], [1, 18], [3, 2], [1, 4], [2, 4], [0, 20]] },
    { name: 'Loch Blue', level: 'Medium', threads: 280, palette: ['#1d3557', '#457b9d', '#0b0b14', '#f1faee', '#2a6f97'], sett: [[0, 24], [2, 8], [1, 16], [3, 2], [1, 6], [4, 12], [2, 4], [0, 8]] },
    { name: 'Ember Plaid', level: 'Easy', threads: 200, palette: ['#c1440e', '#3a1a0e', '#f2a541', '#6b1d1d'], sett: [[0, 30], [1, 12], [2, 4], [1, 12], [3, 18]] },
    { name: 'Snow Dress', level: 'Hard', threads: 300, palette: ['#f4f1ea', '#b3202a', '#14213d', '#d9d4c7', '#0b0b0b'], sett: [[0, 30], [1, 4], [0, 6], [2, 6], [0, 4], [4, 2], [3, 16], [1, 2], [3, 6]] },
    { name: 'Moorland', level: 'Hard', threads: 300, palette: ['#6b705c', '#a5a58d', '#3f4238', '#b7b7a4', '#7a4f3a'], sett: [[0, 24], [2, 6], [1, 14], [4, 2], [1, 6], [3, 10], [2, 4], [0, 12]] },
    { name: 'Harbor Check', level: 'Medium', threads: 220, palette: ['#14213d', '#f4f1ea', '#3a5a80', '#c0392b'], sett: [[0, 24], [1, 6], [0, 6], [2, 16], [3, 2], [2, 4]] },
    { name: 'Thistle', level: 'Hard', threads: 300, palette: ['#5a3a6e', '#2e1a3a', '#9a7ab0', '#2d5a3a', '#e9d8f0'], sett: [[0, 26], [1, 8], [2, 10], [4, 2], [2, 4], [3, 14], [1, 4], [0, 10]] },
    { name: 'Buffalo Check', level: 'Expert', threads: 180, palette: ['#b3202a', '#101010'], sett: [[0, 30], [1, 30]] },
    { name: 'Madras Summer', level: 'Expert', threads: 340, palette: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#f8f4e3', '#ff924c'], sett: [[5, 10], [0, 6], [1, 4], [5, 4], [3, 8], [2, 3], [6, 6], [5, 3], [4, 5], [1, 2], [0, 8], [5, 6], [2, 7], [3, 3]] },
  ] },
  { id: 'bauhaus', name: 'Bauhaus', gen: genBauhaus, variants: [
    { name: 'Primary Grid', level: 'Easy', cells: 5, palette: ['#d62828', '#f7b801', '#1d3557', '#f1faee'], bg: '#f4efe6', ink: '#1b1b1b' },
    { name: 'Mondrian Study', level: 'Medium', kind: 'mondrian', palette: ['#d40920', '#1356a2', '#f7d842'], bg: '#f2f0e6', ink: '#111111' },
    { name: 'Sunset Shapes', level: 'Medium', cells: 6, palette: ['#e76f51', '#f4a261', '#e9c46a', '#264653', '#2a9d8f'], bg: '#fbf3e4', ink: '#22223b' },
    { name: 'Teal & Coral', level: 'Easy', cells: 5, palette: ['#ff6f59', '#254441', '#43aa8b', '#b2b09b', '#ef3054'], bg: '#f5f1e8', ink: '#1b1b1b' },
    { name: 'Blackboard Geometry', level: 'Hard', cells: 7, palette: ['#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f'], bg: '#1d1f21', ink: '#f4f1de' },
    { name: 'Bauhaus Poster', level: 'Medium', cells: 4, palette: ['#e63946', '#1d3557', '#f1c453', '#000000'], bg: '#efe8dc', ink: '#111111', grain: true },
    { name: 'Pastel Modules', level: 'Hard', cells: 8, palette: ['#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff'], bg: '#fffcf5', ink: '#4a4e69' },
    { name: 'Arc Field', level: 'Hard', cells: 7, motifs: ['quarter', 'rings', 'half', 'circle'], palette: ['#003049', '#d62828', '#f77f00', '#fcbf49'], bg: '#eae2b7', ink: '#003049' },
    { name: 'Stripe Mix', level: 'Expert', cells: 9, motifs: ['stripes', 'diag', 'tri', 'square'], palette: ['#2b2d42', '#ef233c', '#8d99ae', '#edf2f4'], bg: '#edf2f4', ink: '#2b2d42' },
    { name: 'Night Modernist', level: 'Medium', kind: 'mondrian', palette: ['#fca311', '#e5e5e5', '#ef476f', '#4ea8de'], bg: '#14213d', ink: '#000000' },
  ] },
  { id: 'lanterns', name: 'Lanterns', gen: genLanterns, variants: [
    { name: 'Lantern Street', level: 'Easy', sky: ['#0b1026', '#1f2452', '#3d2b5a'], roofs: '#120d14', colors: ['#ff4d4d', '#ff8c42', '#ffd166'], strings: 3, bokeh: 30 },
    { name: 'Sky Lantern Night', level: 'Medium', sky: ['#060a1f', '#121a3f', '#2a2350'], strings: 0, sky_lanterns: 90, water: '#0a1030', shore: '#05060d', colors: ['#ffb347'], bokeh: 10 },
    { name: 'Harbor Lanterns', level: 'Medium', sky: ['#070b1f', '#151d45', '#2b2c60'], water: '#0b1532', shore: '#04050c', colors: ['#ffb347', '#ff6b6b', '#ffe29a'], strings: 2, bokeh: 20 },
    { name: 'Garden Party', level: 'Easy', sky: ['#1b2a41', '#324a5f', '#6b5b95'], colors: ['#ffd6e0', '#fff3b0', '#caffbf', '#a0c4ff', '#ffc6ff'], strings: 4, bokeh: 40 },
    { name: 'Moon Festival', level: 'Medium', sky: ['#0a0a1f', '#1d1a3f', '#3a2a55'], moon: [0.76, 0.2], roofs: '#140c10', colors: ['#e63946', '#ffb703', '#fb8500'], strings: 2, bokeh: 18 },
    { name: 'Riverside Glow', level: 'Hard', sky: ['#050916', '#10183a', '#262a58'], water: '#0a1028', shore: '#03040a', colors: ['#ffb347', '#ffd166', '#ff6b6b'], strings: 3, sky_lanterns: 30, bokeh: 30 },
    { name: 'Red Lantern Lane', level: 'Medium', sky: ['#0d0a14', '#22142a', '#3a1f36'], roofs: '#0d070a', colors: ['#d00000', '#e5383b', '#ba181b'], strings: 5, bokeh: 25 },
    { name: 'Paper Moon', level: 'Hard', sky: ['#0a1024', '#1a2346', '#33406e'], moon: [0.22, 0.18], colors: ['#fff1d6', '#ffe8b8', '#fcd9a8'], strings: 3, bokeh: 60 },
    { name: 'Summer Strings', level: 'Hard', sky: ['#101a3a', '#2a2f6a', '#5a4a8a'], colors: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff7eb6', '#ffffff'], strings: 6, bokeh: 50 },
    { name: 'Temple Steps', level: 'Expert', sky: ['#07081a', '#16153a', '#2c2350'], roofs: '#0c080e', colors: ['#ff4d4d', '#ffb347', '#ffd166'], strings: 4, sky_lanterns: 40, bokeh: 35 },
  ] },
  { id: 'aerial', name: 'Fields from Above', gen: genAerial, variants: [
    { name: 'Harvest Patchwork', level: 'Easy', ground: '#6b5b3a', angle: 12, fields: 26, crops: ['#d9b44a', '#a7b45a', '#6f8f3a', '#c49a2c', '#e3cf8a', '#8a6b3a'], hedges: '#3f5f2a', roads: 2, farms: 6 },
    { name: 'Spring Plots', level: 'Medium', ground: '#4f6b2a', angle: -8, fields: 40, crops: ['#7fb069', '#a1c181', '#5e8c31', '#c5d86d', '#4f772d', '#8a6b4a'], hedges: '#2f4f1f', roads: 2, farms: 5 },
    { name: 'Canola Bloom', level: 'Easy', ground: '#5e6b2a', angle: 20, fields: 22, crops: ['#f6d32d', '#f9e45b', '#7fb069', '#5e8c31', '#f6d32d'], hedges: '#3a5a22', roads: 1, farms: 4 },
    { name: 'Pivot Circles', level: 'Medium', ground: '#c2a878', angle: 0, fields: 14, crops: ['#c9a86a', '#b08d57', '#d8c08a', '#9a7a4a'], pivots: 9, roads: 2, farms: 3 },
    { name: 'River Farms', level: 'Hard', ground: '#5a6a3a', angle: -15, fields: 50, crops: ['#8ab17d', '#d9c27a', '#6a994e', '#c5a05a', '#a7c957'], hedges: '#344e25', river: '#3c7fa8', roads: 2, farms: 7 },
    { name: 'Lavender Estate', level: 'Medium', ground: '#6b6a3a', angle: 8, fields: 24, crops: ['#8e6bbf', '#9d7ccf', '#7b5aa6', '#a7b45a', '#d9c27a'], hedges: '#3f4f2a', roads: 1, farms: 4 },
    { name: 'Autumn Quilt', level: 'Hard', ground: '#5a4a2a', angle: 30, fields: 60, crops: ['#b5651d', '#d9a441', '#8a9a5b', '#c0392b', '#e3cf8a', '#6b4226'], hedges: '#4a3a1a', roads: 2, farms: 6 },
    { name: 'Vineyard Rows', level: 'Hard', ground: '#7a6a4a', angle: -22, fields: 30, crops: ['#5e7d32', '#6f8f3a', '#4f6b2a', '#8a9a5b', '#9a8a5a'], hedges: '#2f4a1f', roads: 2, farms: 4 },
    { name: 'Rice Terraces', level: 'Expert', ground: '#4a6a2a', terraces: 34, crops: ['#7fb069', '#a7c957', '#5e8c31', '#b5d99c', '#6a994e'], water: '#9fc3cf', wall: '#4a3f2a', flooded: 0.3, trees: 50, treeCol: '#2f5a2a', farms: 4 },
    { name: 'Snowy Fields', level: 'Expert', ground: '#8a8a7a', angle: 10, fields: 34, crops: ['#d8d4c8', '#c9c2b0', '#bdb6a0', '#e6e2d6'], hedges: '#3a4a3a', roads: 2, farms: 5, snow: 0.38 },
  ] },
  { id: 'regatta', name: 'Regattas', gen: genRegatta, variants: [
    { name: 'Summer Regatta', level: 'Easy', horizon: 0.42, sky: ['#3d8fd1', '#9dccef', '#e3f2fb'], sun: [0.8, 0.15], clouds: 4, shore: '#5a7f5a', sea: ['#2b7bb9', '#1a4f7f'], boats: 9, hulls: ['#ffffff', '#1d3557', '#e63946'], sails: ['#ffffff', '#f1faee'], spinnaker: 0.4, spinnakers: ['#e63946', '#ffb703', '#219ebc', '#8338ec'] },
    { name: 'Spinnaker Run', level: 'Medium', horizon: 0.4, sky: ['#2f86d6', '#8cc8f2', '#e6f5fd'], clouds: 3, shore: '#6a8f5a', sea: ['#2a8fc0', '#155a8a'], boats: 12, hulls: ['#ffffff', '#0b3d91'], sails: ['#ffffff'], spinnaker: 0.9, spinnakers: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff7eb6'] },
    { name: 'Harbor Race', level: 'Medium', horizon: 0.45, sky: ['#6fa8d8', '#c6e0f2'], clouds: 5, shore: '#8a8f99', sea: ['#3a7fa8', '#1d4e6f'], boats: 10, hulls: ['#ffffff', '#c0392b', '#2c3e50'], sails: ['#ffffff', '#ecf0f1'], spinnaker: 0.3, spinnakers: ['#c0392b', '#f1c40f'], buoys: 6 },
    { name: 'Evening Sail', level: 'Medium', horizon: 0.44, sky: ['#2c2a4a', '#a4507a', '#f6a26b'], sun: [0.3, 0.38], clouds: 2, cloudCol: 'rgba(255,200,170,0.4)', shore: '#3a2a3a', sea: ['#7a4a63', '#2a1f36'], chop: 1, boats: 8, hulls: ['#f4f1ea', '#2b2d42'], sails: ['#fde2c8', '#f6d5c0'], spinnaker: 0.3, spinnakers: ['#ffb703', '#e63946'] },
    { name: 'Windy Bay', level: 'Hard', horizon: 0.38, sky: ['#5a8fbf', '#a9c8e0', '#dde9f2'], clouds: 7, shore: '#4f6a4a', sea: ['#2a6f97', '#0f3d5a'], chop: 2.2, boats: 14, hulls: ['#ffffff', '#1d3557', '#e63946', '#f4a261'], sails: ['#ffffff', '#f1faee'], spinnaker: 0.35, spinnakers: ['#e63946', '#ffb703', '#2a9d8f'] },
    { name: 'Classic Yachts', level: 'Medium', horizon: 0.42, sky: ['#7fb3e0', '#d4e8f6'], clouds: 3, shore: '#5f7a5a', sea: ['#2f6f9f', '#163f63'], boats: 7, hulls: ['#1b2a41', '#6b2737', '#0b3d2e', '#f4f1ea'], sails: ['#f2e6cf', '#efe1c6'], spinnaker: 0, spinnakers: ['#ffffff'] },
    { name: 'Island Cup', level: 'Easy', horizon: 0.44, sky: ['#3fa0e0', '#a6dcf7', '#effafe'], sun: [0.2, 0.12], clouds: 4, shore: '#4f8f4a', sea: ['#2fc4d0', '#128fb0'], boats: 8, hulls: ['#ffffff', '#ff6b6b', '#ffd166'], sails: ['#ffffff'], spinnaker: 0.5, spinnakers: ['#ff6b6b', '#ffd166', '#06d6a0', '#118ab2'] },
    { name: 'Grey Day Race', level: 'Hard', horizon: 0.42, sky: ['#7c8794', '#aab3bc', '#cfd5da'], clouds: 6, cloudCol: 'rgba(235,238,242,0.55)', shore: '#5a6460', sea: ['#56687a', '#2b3845'], chop: 1.6, boats: 12, hulls: ['#ffffff', '#2b2d42', '#ef233c'], sails: ['#ffffff', '#edf2f4'], spinnaker: 0.25, spinnakers: ['#ef233c', '#ffb703'] },
    { name: 'Sunset Fleet', level: 'Hard', horizon: 0.46, sky: ['#3a2050', '#b5536b', '#f39b6d', '#ffd49a'], sun: [0.62, 0.42], clouds: 2, cloudCol: 'rgba(255,190,150,0.4)', shore: '#2e1f2e', sea: ['#a35a5a', '#3a2238'], boats: 18, hulls: ['#2b2d42', '#f4f1ea'], sails: ['#ffe1c4', '#fcd5b5'], spinnaker: 0.35, spinnakers: ['#ffb703', '#e63946', '#2a9d8f'] },
    { name: 'Lake Sailing', level: 'Easy', horizon: 0.5, sky: ['#5aa9e6', '#b8dcf5', '#eef7fd'], clouds: 3, shore: '#3f6b3a', sea: ['#3a8a9a', '#1d5a68'], boats: 6, hulls: ['#ffffff', '#e63946'], sails: ['#ffffff'], spinnaker: 0.3, spinnakers: ['#ffd166', '#ef476f'] },
  ] },
  { id: 'snowvillage', name: 'Snowy Villages', gen: genSnowVillage, variants: [
    { name: 'Winter Village', level: 'Easy', sky: ['#7fa6cf', '#c7d9ea', '#eef3f8'], snowFar: '#dfe8f1', pineFar: '#6f8a99', snow: '#f4f8fb', houses: 10, walls: ['#a63d40', '#e9b872', '#6a8eae', '#90a959', '#f4f1ea'], roof: '#4a3a30', smoke: true, pines: 14, pine: '#2f5d50', church: 0.7, snowfall: 0.6 },
    { name: 'Christmas Eve', level: 'Medium', night: true, sky: ['#0b1030', '#1c2756', '#2f3d7a'], moon: [0.8, 0.15], snowFar: '#9fb0cf', pineFar: '#2a3a55', snow: '#c9d6ea', houses: 11, walls: ['#a63d40', '#7a5a3a', '#4a6a8a', '#5a7a4a'], roof: '#2a1f1a', smoke: true, lights: true, pines: 16, pine: '#1a3a32', church: 0.3, snowfall: 0.8 },
    { name: 'Alpine Hamlet', level: 'Medium', sky: ['#4a86c5', '#a7cbea', '#e6f1fa'], snowFar: '#eef3f8', pineFar: '#4f6f7f', snow: '#f7fafc', houses: 9, walls: ['#8a5a3a', '#a0704a', '#7a4a2a', '#f4f1ea'], roof: '#3a2a20', smoke: true, pines: 22, pine: '#244a3c', snowfall: 0.2 },
    { name: 'Frosty Morning', level: 'Easy', sky: ['#f2c7a8', '#f7e3d0', '#dfe9f2'], snowFar: '#f2e6e0', pineFar: '#8a8a9a', snow: '#fbf8f6', houses: 9, walls: ['#c0504d', '#f0c27b', '#7a9ec0', '#9bbf6a'], roof: '#5a4030', smoke: true, pines: 12, pine: '#3a5a50', church: 0.62, snowfall: 0.3 },
    { name: 'Snowfall Lane', level: 'Hard', sky: ['#8a9aaa', '#b8c4ce', '#dfe5ea'], snowFar: '#d8e0e8', pineFar: '#7a8a96', snow: '#eef2f5', houses: 12, walls: ['#a63d40', '#e9b872', '#6a8eae', '#90a959'], roof: '#4a3a30', smoke: true, pines: 18, pine: '#3a5a52', snowfall: 2.6 },
    { name: 'Northern Lights Town', level: 'Hard', night: true, sky: ['#020812', '#0b1f3a', '#173a5e'], aurora: ['#39ffb0', '#c85cff', '#2fd3c9'], snowFar: '#7f97b5', pineFar: '#1a2a40', snow: '#b8c8dc', houses: 10, walls: ['#8a3a3a', '#5a4a3a', '#3a5a7a'], roof: '#1a1412', smoke: true, pines: 18, pine: '#0f2a26', snowfall: 0.3 },
    { name: 'Cabin Glow', level: 'Medium', dusk: true, sky: ['#3a3f6b', '#7a6a9a', '#e2a07a'], snowFar: '#c9c4d8', pineFar: '#4a4a6a', snow: '#e6e2ee', houses: 6, walls: ['#7a4a2a', '#8a5a3a', '#6a3a22'], roof: '#2a1a14', smoke: true, pines: 24, pine: '#1f3a32', snowfall: 0.5 },
    { name: 'Skating Pond', level: 'Medium', sky: ['#6fa0d0', '#bcd5ec', '#eef4fa'], snowFar: '#e0e9f2', pineFar: '#6a8494', snow: '#f5f9fc', pond: true, houses: 10, walls: ['#c0504d', '#e9b872', '#6a8eae', '#90a959', '#f4f1ea'], roof: '#4a3a30', smoke: true, pines: 12, pine: '#2f5d50', church: 0.82, snowfall: 0.4 },
    { name: 'Blue Hour Snow', level: 'Hard', dusk: true, sky: ['#1f2f57', '#3e5a8f', '#8aa4cf'], snowFar: '#9fb3d6', pineFar: '#2a3a5a', snow: '#c6d4ea', houses: 12, walls: ['#a63d40', '#c99a52', '#4a6a8e', '#6a8a4a'], roof: '#1f1a20', smoke: true, lights: true, pines: 16, pine: '#1a3040', church: 0.45, snowfall: 0.7 },
    { name: 'Mountain Lodge', level: 'Expert', sky: ['#5a8fc5', '#aac9e6', '#e8f1f9'], snowFar: '#eef3f8', pineFar: '#4a6a7a', snow: '#f6f9fb', houses: 16, walls: ['#8a5a3a', '#a0704a', '#a63d40', '#6a8eae', '#e9b872'], roof: '#3a2a20', smoke: true, pines: 32, pine: '#244a3c', snowfall: 1.4 },
  ] },
);

// Every illustration as { id, family, v, name, level, seed }. The seed is a hash of the family id and
// the variant's position, so adding variants at the end never changes an existing picture.
const SAMPLES = SAMPLE_FAMILIES.flatMap(f => f.variants.map((v, i) => ({ id: `${f.id}-${i + 1}`, family: f, v, name: v.name, level: v.level, seed: hashStr(`${f.id}:${i}:piecework`) })));
// Look-ups by id; sampleById falls back to the first illustration for an unknown id.
const SAMPLE_INDEX = new Map(SAMPLES.map(s => [s.id, s]));
const sampleById = id => SAMPLE_INDEX.get(id) || SAMPLES[0];
// Difficulty levels, easiest first (used by the gallery's level filter).
const SAMPLE_LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];

// The Illustrations tab shows a curated 44 — the pattern families and the recoloured copies are gone from the
// gallery. Every other sample above stays resolvable by id, so saved puzzles that use one still open.
const DRAWN_FAMILIES = [
  { id: 'landscapes', name: 'Landscapes' }, { id: 'water', name: 'Water' }, { id: 'towns', name: 'Towns' },
  { id: 'nightsky', name: 'Night sky' }, { id: 'patterns', name: 'Patterns' },
];
// The illustrations each gallery family shows, in gallery order.
const DRAWN_KEEP = {
  landscapes: ['ridge-1', 'ridge-3', 'ridge-5', 'meadow-2', 'meadow-3', 'meadow-4', 'woods-1', 'woods-3', 'aerial-5', 'aerial-9', 'balloons-2', 'balloons-4'],
  water: ['lighthouse-1', 'lighthouse-7', 'reef-1', 'reef-8', 'regatta-2', 'regatta-9', 'koi-1', 'koi-10', 'map-1', 'map-4'],
  towns: ['city-3', 'city-10', 'village-1', 'village-2', 'snowvillage-2', 'snowvillage-8', 'books-1'],
  nightsky: ['planets-1', 'planets-8', 'fireworks-3', 'fireworks-7', 'lanterns-2', 'lanterns-9'],
  patterns: ['glass-4', 'mandala-3', 'quilt-5', 'marble-9', 'tiles-4', 'tartan-1', 'bauhaus-1', 'challenge-1', 'challenge-3'],
};
// Gallery entries: id, name, level, gallery family, and the original family name as a search tag.
// Ids missing from SAMPLES are skipped rather than breaking the gallery.
const DRAWN = DRAWN_FAMILIES.flatMap(f => DRAWN_KEEP[f.id].filter(id => SAMPLE_INDEX.has(id)).map(id => {
  const s = SAMPLE_INDEX.get(id);
  return { id, name: s.name, level: s.level, family: f, tags: s.family.name };
}));
// Gallery entries by id. An id that is in SAMPLES but not here is a retired illustration: hidden from
// the gallery but still playable from a saved puzzle.
const DRAWN_INDEX = new Map(DRAWN.map(d => [d.id, d]));
