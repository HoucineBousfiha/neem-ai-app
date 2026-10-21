/**
 * Whether two answers from the server hold the same data. A reload or poll that changed nothing then
 * keeps the copy already shown, so the screen doesn't render again for it.
 */
export const sameData = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
