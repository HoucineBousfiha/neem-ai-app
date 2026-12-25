// Copied from src/shared/marketplace/recommend.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The order of the cart's recommendations. Pure: the server ranks the products (recommend.ts in
// src/lib/server/marketplace), this decides how the categories share the list.

/**
 * Products from the cart's categories first, taking turns between them so a cart with a serum and a
 * sunscreen shows both kinds from the first row, then everything else, best first. `products` is
 * already ranked; `categories` are the cart's, the last added first.
 */
export function shareByCategory<T extends { categoryId: string }>(products: readonly T[], categories: readonly string[], limit: number): T[] {
  const queues = [...new Set(categories)].map((id) => products.filter((product) => product.categoryId === id));
  const turns: T[] = [];
  for (let round = 0; queues.some((queue) => round < queue.length); round++) {
    for (const queue of queues) if (queue[round]) turns.push(queue[round]);
  }
  const taken = new Set(turns);
  return [...turns, ...products.filter((product) => !taken.has(product))].slice(0, limit);
}
