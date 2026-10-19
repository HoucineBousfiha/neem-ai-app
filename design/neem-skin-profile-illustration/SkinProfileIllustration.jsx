// Animated "Your skin profile" illustration (input -> concern chips -> Forehead · T-zone card).
// Transparent background; place it between the card's intro text and the disclaimer.
// Put neem-skin-profile.svg in /public/assets/how-it-works/.
import { Box } from '@chakra-ui/react';

export default function SkinProfileIllustration({ src = '/assets/how-it-works/neem-skin-profile.svg', ...props }) {
  return (
    <Box
      as="img"
      src={src}
      alt=""               // decorative: the card's own text describes the feature
      aria-hidden="true"
      width="498"
      height="270"
      display="block"
      w="calc(100% + 16px)" // the SVG has an 8px transparent margin for the focus glow;
      mx="-8px"             // pull it out so the input lines up with the card text
      h="auto"
      draggable={false}
      loading="lazy"
      {...props}
    />
  );
}
