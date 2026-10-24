// Matches an API path ("simulations/abc/retry") against the router's patterns ("simulations/:id/retry").
// Pure, so it's unit-tested without loading any route.

export type RouteTable<M> = readonly (readonly [pattern: string, module: M])[];

export type RouteMatch<M> = { module: M; params: Record<string, string> };

const segments = (path: string) => path.split("/").filter(Boolean);

/**
 * The route for `path`, with its `:param` values decoded. A literal segment beats a parameter, as
 * file routes did ("skin-profiles/latest" before "skin-profiles/:id"), whatever the table's order.
 */
export function matchRoute<M>(routes: RouteTable<M>, path: string): RouteMatch<M> | null {
  const parts = segments(path);
  let best: (RouteMatch<M> & { literals: number }) | null = null;
  for (const [pattern, module] of routes) {
    const expected = segments(pattern);
    if (expected.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let literals = 0;
    const matches = expected.every((segment, i) => {
      if (segment.startsWith(":")) {
        try {
          params[segment.slice(1)] = decodeURIComponent(parts[i]);
        } catch {
          return false;
        }
        return true;
      }
      literals++;
      return segment === parts[i];
    });
    if (matches && (!best || literals > best.literals)) best = { module, params, literals };
  }
  return best && { module: best.module, params: best.params };
}
