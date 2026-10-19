// React wrapper for the Neem animated hero leaves.
// Works in plain React, Next.js (client component) or with Chakra UI.
//
//   <Box as="section" ref={heroRef} className="neem-hero" minH="100vh">
//     <HeroLeaves heroRef={heroRef} assetBase="/assets/hero" />
//     ...headline, store buttons, phone mockup...
//   </Box>
'use client';

import { useEffect, useRef } from 'react';
import { mountHeroLeaves } from './neem-hero-leaves.js';
import './neem-hero-leaves.css';

export default function HeroLeaves({ heroRef, assetBase = '/assets/hero', ext = 'webp', ...options }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return undefined;
    const destroy = mountHeroLeaves(ref.current, {
      hero: heroRef?.current || ref.current.parentElement,
      assetBase,
      ext,
      ...options,
    });
    return destroy;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetBase, ext]);

  return <div ref={ref} className="neem-leaves" aria-hidden="true" />;
}
