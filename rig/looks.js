// Five retro looks, after the project's style references (late-'80s neon one-piece, early-'80s racing suit, late-'90s newschool baggy,
// mid-'80s dusk snowboarder, early-'90s neon halfpipe). Colours are sRGB hex.
module.exports = [
  {
    id: 'neon', title: 'Neon one-piece', era: "Late '80s hot-dog", gear: 'ski', move: 'daffy', preset: 'female', bg: 'night', yaw: -28, pitch: -14,
    cut: { onepiece: true, baggy: 0.7, collarUp: 0.035 }, head: { kind: 'hair', headband: true, longHair: true, volume: 0.006 }, eyes: { kind: 'goggles', big: true },
    parts: { belt: true, collar: 'belt', cuff: true },
    col: { skin: '#e9b896', jacket: '#d92f78', sleeve: '#d92f78', yoke: '#ff5576', belt: '#ffd21f', pants: '#d92f78', glove: '#ff6b62', boot: '#f3f1ec',
      hair: '#d6ad66', headband: '#ff3a8c', goggle: '#ffd21f', lens: '#2b1d16', band: '#ffd21f', pipe: '#ffffff', panel: '#ff5576', hat: '#d6ad66', cuff: '#ffd21f' },
    ski: { length: 1.95, width: 0.072, top: '#ff8fbd', mark: '#1b2a6b', logo: 'star', twin: false }, pole: { shaft: '#f2f2f2', grip: '#ff5576', basket: '#222222' },
  },
  {
    id: 'racer', title: 'Racing two-tone', era: "Early '80s", gear: 'ski', move: 'spread', preset: 'male', bg: 'day', yaw: 18, pitch: -8,
    cut: { onepiece: true, baggy: 0.15, collarUp: 0.015 }, head: { kind: 'hair', volume: 0.014 }, eyes: { kind: 'shades' },
    parts: { sleeveFull: true, piping: true, pantStripe: true, collar: 'sleeve' },
    col: { skin: '#c98d6a', jacket: '#d6311d', sleeve: '#1c2550', pants: '#d6311d', pipe: '#f4f1ea', glove: '#e8e5de', boot: '#c22818',
      hair: '#6b4026', goggle: '#b8923f', lens: '#2e2119', band: '#f4f1ea', belt: '#1c2550', yoke: '#d6311d', panel: '#1c2550', headband: '#1c2550', hat: '#6b4026', cuff: '#1c2550' },
    ski: { length: 1.9, width: 0.07, top: '#e2452c', mark: '#f4f1ea', logo: 'star', twin: false }, pole: { shaft: '#c9ccd1', grip: '#1c2550', basket: '#d6311d' },
  },
  {
    id: 'newschool', title: 'Newschool baggy', era: "Late '90s", gear: 'ski', move: 'ironcross', preset: 'male', bg: 'blue', yaw: -35, pitch: -18,
    cut: { baggy: 1.0, collarUp: 0.03 }, head: { kind: 'hair', spiky: true, volume: 0.01 }, eyes: { kind: 'goggles', big: true },
    parts: { kneePanel: true },
    col: { skin: '#d9a07e', jacket: '#2f343b', sleeve: '#2f343b', pants: '#2b2f35', panel: '#d9622b', glove: '#1b1b1d', boot: '#24272d',
      hair: '#f1d98e', goggle: '#c8ccd2', lens: '#9fc3e0', band: '#2f343b', belt: '#2f343b', yoke: '#2f343b', pipe: '#2f343b', headband: '#2f343b', hat: '#f1d98e', cuff: '#2f343b' },
    ski: { length: 1.75, width: 0.095, top: '#f2b81e', mark: '#16181c', logo: 'swirl', twin: true }, pole: { shaft: '#c8322a', grip: '#16181c', basket: '#16181c' },
  },
  {
    id: 'dusk', title: 'Dusk session', era: "Mid '80s", gear: 'board', move: 'method', tuck: 1.6, preset: 'male', bg: 'dusk', yaw: 20, pitch: -16,
    cut: { baggy: 0.28, collarUp: 0.02 }, head: { kind: 'beanie' }, eyes: { kind: 'goggles' },
    parts: {},
    col: { skin: '#a86b4c', jacket: '#1d2235', sleeve: '#1d2235', pants: '#7a1f2b', glove: '#d6342b', boot: '#2a2a2a', hat: '#efe9df', cuff: '#efe9df',
      hair: '#3b2a20', goggle: '#222222', lens: '#c48b3a', band: '#1d2235', belt: '#1d2235', yoke: '#1d2235', pipe: '#1d2235', panel: '#1d2235', headband: '#efe9df' },
    board: { length: 1.55, width: 0.27, top: '#f1ece2', mark: '#c3342a', word: 'Park 101', style: 'script', nose: 'pointed' },
  },
  {
    id: 'halfpipe', title: 'Neon halfpipe', era: "Early '90s", gear: 'board', move: 'indy', tuck: 2.0, preset: 'male', bg: 'blue', yaw: -24, pitch: -20,
    cut: { baggy: 0.38, collarUp: 0.025 }, head: { kind: 'beanie', cuff: true, longHair: true }, eyes: { kind: 'goggles', big: true },
    parts: { sidePanel: true, kneePanel: true, thighPanel: true, cuff: true },
    col: { skin: '#e2ad8c', jacket: '#d9d6ea', sleeve: '#d9d6ea', band: '#6a3fa0', panel: '#6a3fa0', pants: '#f2e33a', glove: '#24203a', boot: '#2a2a33',
      hat: '#ff2f7d', cuff: '#1d1d2b', hair: '#e8cf86', goggle: '#1d1d2b', lens: '#5ec8f0', belt: '#6a3fa0', yoke: '#d9d6ea', pipe: '#6a3fa0', headband: '#ff2f7d' },
    board: { length: 1.5, width: 0.27, top: '#f4f2ee', mark: '#232a6b', word: 'TERRAIN', style: 'block', band: '#f2e33a', nose: 'round' },
  },
];
