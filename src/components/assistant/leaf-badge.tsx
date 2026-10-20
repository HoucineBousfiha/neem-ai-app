import { View } from "react-native";

import { NeemLeaf } from "@/components/brand/neem-leaf";

/**
 * The Neem Assistant's sign: the Neem leaf on a solid round disc, like Neem's bubbles (beside each
 * reply, the top bar, the greeting).
 */
export function LeafBadge({ size }: { size: number }) {
  return (
    <View
      accessible={false}
      className="items-center justify-center rounded-full border border-glass-edge/60 bg-surface dark:border-glass-edge/30"
      style={{ width: size, height: size }}
    >
      <NeemLeaf size={Math.round(size * 0.58)} />
    </View>
  );
}
