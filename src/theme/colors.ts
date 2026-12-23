import { useColorScheme } from "nativewind";

import { palette, type ThemeColors } from "./palette";

export { palette, type ThemeColors };

export function useThemeColors(): ThemeColors {
  const { colorScheme } = useColorScheme();
  return colorScheme === "dark" ? palette.dark : palette.light;
}
