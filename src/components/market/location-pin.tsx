import Svg, { Path } from "react-native-svg";

/**
 * The filled teardrop location pin of the design (a hole in its head), drawn as a vector so it looks
 * the same on iOS and Android: SF Symbols has no teardrop pin.
 */
export function LocationPin({ size = 18, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path
        fill={color}
        fillRule="evenodd"
        d="M12 2C8.13 2 5 5.13 5 9c0 4.8 5.4 11.25 6.27 12.27a.96.96 0 0 0 1.46 0C13.6 20.25 19 13.8 19 9c0-3.87-3.13-7-7-7Zm0 9.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2Z"
      />
    </Svg>
  );
}
