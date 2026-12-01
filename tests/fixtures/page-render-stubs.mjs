// Render-only stand-ins for next/image and the page metadata helper (01/12), for tests that load components with
// their own module maps. next/image becomes a plain <img> with the props the browser would receive.
import React from 'react';
import * as remoteImages from '../../lib/images/remote-images.ts';

export const imageRenderStubs = {
  'next/image': { default: ({ fill, unoptimized, preload, ...props }) => React.createElement('img', props) },
  '@/lib/images/remote-images': remoteImages,
};

export const pageMetadataStubs = {
  '@/lib/seo/metadata': { pageMetadata: (metadata) => metadata },
};

// Product page SEO (canonical/OG metadata and Product JSON-LD) is covered by seo-page-metadata.test.mjs.
export const productPageSeoStubs = {
  ...pageMetadataStubs,
  '@/lib/seo/product-json-ld': { buildProductJsonLd: () => null },
  '@/lib/seo/local-business': { serializeJsonLd: JSON.stringify },
  '@/lib/seo/site-url': { getSiteUrl: () => 'http://localhost:3000' },
};
