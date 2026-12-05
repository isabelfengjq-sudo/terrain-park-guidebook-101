import type { Content, MotionFile, SkeletonSpec } from "./types";

const base = import.meta.env.BASE_URL;
const cache = new Map<string, Promise<unknown>>();

function getJson<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(`${base}${path}`).then((r) => {
        if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
        return r.json();
      }),
    );
  }
  return cache.get(path) as Promise<T>;
}

export const loadContent = () => getJson<Content>("content.json");
export const loadSkeleton = () => getJson<SkeletonSpec>("skeleton.json");
export const loadMotion = (file: string) => getJson<MotionFile>(file);
