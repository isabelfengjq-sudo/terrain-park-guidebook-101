// Shared filters and gradients for every layer of the lodge scene. They live in
// one zero-size SVG so each layer can reference them by id.

function Grain({
  id,
  freq,
  seed,
  dark,
  light,
  lightOpacity = 0.45,
}: {
  id: string;
  freq: string;
  seed: number;
  dark: number;
  light: number;
  lightOpacity?: number;
}) {
  return (
    <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves={4} seed={seed} result="n" />
      {/* Dark streaks where the blue channel of the noise is low. */}
      <feColorMatrix in="n" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 -2.6 0 ${1.42 * dark}`} result="da" />
      <feFlood floodColor="#160e08" floodOpacity="0.9" />
      <feComposite in2="da" operator="in" result="dk" />
      {/* Pale streaks where the red channel is high: worn, sun-bleached fibres. */}
      <feColorMatrix in="n" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.6 0 0 0 ${-1.48 + 0.2 * light}`} result="la" />
      <feFlood floodColor="#d7b48c" floodOpacity={lightOpacity} />
      <feComposite in2="la" operator="in" result="lt" />
      <feMerge result="m">
        <feMergeNode in="SourceGraphic" />
        <feMergeNode in="dk" />
        <feMergeNode in="lt" />
      </feMerge>
      <feComposite in="m" in2="SourceAlpha" operator="in" />
    </filter>
  );
}

export function LodgeDefs() {
  return (
    <svg className="lodge-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <Grain id="tp-grain-v" freq="0.16 0.0055" seed={7} dark={1} light={1} />
        <Grain id="tp-grain-v2" freq="0.2 0.008" seed={23} dark={0.95} light={0.6} />
        <Grain id="tp-grain-h" freq="0.0045 0.15" seed={13} dark={1} light={0.8} />
        <Grain id="tp-grain-wall" freq="0.011 0.22" seed={5} dark={0.92} light={0.5} lightOpacity={0.2} />

        <filter id="tp-cast" x="-20%" y="-10%" width="140%" height="130%">
          <feColorMatrix type="matrix" values="0 0 0 0 0.04  0 0 0 0 0.02  0 0 0 0 0.01  0 0 0 0.55 0" />
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter id="tp-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>

        {/* Warm pool of light from each puck light, falling down the back wall. */}
        <radialGradient id="tp-pool" cx="0.5" cy="0" r="0.5">
          <stop offset="0" stopColor="#ffd9a3" stopOpacity="0.62" />
          <stop offset="0.35" stopColor="#ffc98a" stopOpacity="0.26" />
          <stop offset="1" stopColor="#ffc07a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="tp-floorpool" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffcf94" stopOpacity="0.32" />
          <stop offset="1" stopColor="#ffcf94" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="tp-puck" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6e2" stopOpacity="0.95" />
          <stop offset="0.25" stopColor="#ffd9a0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffc47e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tp-backshade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="0.5" stopColor="#000" stopOpacity="0.08" />
          <stop offset="1" stopColor="#000" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id="tp-divshadow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="0.4" stopColor="#000" stopOpacity="0.42" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0.42" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        {/* Side faces: lit by the slot's own light at the back, darker at the front edge. */}
        <linearGradient id="tp-side-l" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.5" />
          <stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="tp-side-r" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.5" />
          <stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="tp-sidefade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd8a6" stopOpacity="0.14" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="tp-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9cf" stopOpacity="0.1" />
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id="tp-round" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffe6c4" stopOpacity="0.22" />
          <stop offset="0.25" stopColor="#ffe6c4" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="tp-header" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9cf" stopOpacity="0.12" />
          <stop offset="0.12" stopColor="#ffe9cf" stopOpacity="0.02" />
          <stop offset="0.85" stopColor="#000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>

        {/* Gear shading: top catches the light, tails sit in shadow. */}
        <linearGradient id="tp-gearshade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1db" stopOpacity="0.2" />
          <stop offset="0.28" stopColor="#fff1db" stopOpacity="0" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000" stopOpacity="0.42" />
        </linearGradient>
        <linearGradient id="tp-gearround" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.18" stopColor="#fff" stopOpacity="0.07" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
        {/* Tip and tail rise towards the viewer: a soft highlight, then a faint crease. */}
        <linearGradient id="tp-tip" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.26" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="0.78" stopColor="#000" stopOpacity="0.07" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="tp-tail" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="0.78" stopColor="#000" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="tp-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5d646c" />
          <stop offset="0.35" stopColor="#e3e8ec" />
          <stop offset="0.6" stopColor="#a7afb7" />
          <stop offset="1" stopColor="#4b5158" />
        </linearGradient>
        <linearGradient id="tp-plastic" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.25" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="0.65" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <radialGradient id="tp-contact" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.7" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tp-fade-orange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e0823f" stopOpacity="0.95" />
          <stop offset="1" stopColor="#d9783a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="tp-mat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c1814" />
          <stop offset="1" stopColor="#2f2923" />
        </linearGradient>
      </defs>
    </svg>
  );
}
