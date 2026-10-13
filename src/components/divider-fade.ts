/**
 * Vertical gradient for a compare divider: invisible at the top, easing in to fully solid by the
 * middle (no visible tip). `color` is a #RRGGBB hex; the alpha steps follow an ease-in curve.
 */
export function dividerFade(color: string) {
  return `linear-gradient(to bottom, ${color}00 0%, ${color}0D 8%, ${color}26 16%, ${color}59 26%, ${color}A6 36%, ${color}E6 46%, ${color} 56%)`;
}
