import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { View } from "react-native";

import { productHref } from "@/lib/marketplace/catalog";
import { useStartSimulation } from "@/lib/start-simulation";

/**
 * `neemaiapp://try/<slug>`: a product handed over by the website (PLAN.md 7.15). It lands on "See it
 * on me" at once, with the product's page underneath, so Back leads to its shops and prices. A guest
 * signs in first and goes on from there.
 */
export default function TryProduct() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const start = useStartSimulation();
  const handed = useRef(false);

  useEffect(() => {
    if (!slug || handed.current) return;
    handed.current = true;
    router.replace(productHref(slug));
    requestAnimationFrame(() => start(slug));
  }, [slug, start]);

  return <View className="flex-1 bg-canvas" />;
}
