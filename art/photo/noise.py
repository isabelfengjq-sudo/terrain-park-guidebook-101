"""Vectorised 2D gradient noise for terrain and texture masks."""
import numpy as np


class Noise:
    def __init__(self, seed: int):
        r = np.random.default_rng(seed)
        p = r.permutation(256)
        self.perm = np.concatenate([p, p])
        a = r.random(256) * 2 * np.pi
        self.gx, self.gy = np.cos(a), np.sin(a)

    def _g(self, ix, iy, dx, dy):
        h = self.perm[self.perm[ix] + iy]
        return self.gx[h] * dx + self.gy[h] * dy

    def __call__(self, x, y):
        x = np.asarray(x, dtype=np.float64)
        y = np.asarray(y, dtype=np.float64)
        x0, y0 = np.floor(x), np.floor(y)
        fx, fy = x - x0, y - y0
        ix, iy = x0.astype(np.int64) & 255, y0.astype(np.int64) & 255
        jx, jy = (ix + 1) & 255, (iy + 1) & 255
        u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
        v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
        a = self._g(ix, iy, fx, fy)
        b = self._g(jx, iy, fx - 1, fy)
        c = self._g(ix, jy, fx, fy - 1)
        d = self._g(jx, jy, fx - 1, fy - 1)
        return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v

    def fbm(self, x, y, octaves=5, lac=2.0, gain=0.5):
        s, amp, f, norm = 0.0, 1.0, 1.0, 0.0
        for o in range(octaves):
            s = s + amp * self(x * f + o * 17.3, y * f - o * 9.1)
            norm += amp
            amp *= gain
            f *= lac
        return s / norm

    def ridged(self, x, y, octaves=6, lac=2.05, gain=0.5):
        """Sharp ridges like eroded alpine crests, roughly in 0..1."""
        s, amp, f, w, norm = 0.0, 1.0, 1.0, 1.0, 0.0
        for o in range(octaves):
            n = 1.0 - np.abs(self(x * f + o * 31.7, y * f + o * 7.9) * 1.6)
            n = n * n * w
            w = np.clip(n * 1.6, 0, 1)
            s = s + amp * n
            norm += amp
            amp *= gain
            f *= lac
        return s / norm


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
