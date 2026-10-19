// Animated "Scan a product" illustration for the How-it-works card (step 03).
// Transparent background, loops every 5 s, respects prefers-reduced-motion.
//
// Put neem-scan.svg (and the optional neem-scan.webp fallback) in /public/assets/how-it-works/.
//
//   <ScanIllustration />                       // default 300x220, scales with the card
//   <ScanIllustration maxW="260px" />          // Chakra-style sizing prop
import { Box } from '@chakra-ui/react';

export default function ScanIllustration({ src = '/assets/how-it-works/neem-scan.svg', maxW = '300px', ...props }) {
  return (
    <Box
      as="img"
      src={src}
      alt=""                 // decorative: the card title already says "Scan a product"
      aria-hidden="true"
      width="300"
      height="220"
      w="100%"
      maxW={maxW}
      h="auto"
      mx="auto"
      display="block"
      draggable={false}
      loading="lazy"
      {...props}
    />
  );
}
