import { Children, isValidElement, type ReactNode } from "react";
import Animated from "react-native-reanimated";

import { useMotion } from "@/theme/motion";

/**
 * Its children enter one after another: each top-level block rises in `step` ms after the one
 * before, starting after `delay` ms (children that render nothing are skipped). Each block gets a
 * plain wrapper, so don't pass layout children that rely on being direct flex children (spacers,
 * `mt-auto`). Still with Reduce Motion.
 */
export function Cascade({ children, delay = 0, step = 70 }: { children: ReactNode; delay?: number; step?: number }) {
  const motion = useMotion();
  const blocks = Children.toArray(children).filter(isValidElement);
  return (
    <>
      {blocks.map((block, i) => (
        <Animated.View key={block.key ?? i} entering={motion.stagger(i, delay, step)}>
          {block}
        </Animated.View>
      ))}
    </>
  );
}
