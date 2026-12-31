// Existing presentation regressions render without installing a tracking client.
import { analyticsItem } from '../../lib/analytics/client.ts';
import * as brandConfig from '../../lib/brand.ts';
import * as photoBackground from '../../lib/images/photo-background.ts';
import * as cardPhotoFraming from '../../lib/catalog/card-photo-framing.ts';
import * as productPresentation from '../../lib/catalog/product-presentation.ts';
import * as mateCardFeatures from '../../lib/catalog/mate-card-features.ts';
import * as materoTaxonomy from '../../lib/catalog/matero-taxonomy.ts';
import * as colorSwatch from '../../lib/products/color-swatch.ts';
import React from 'react';

// Shared perfume note chips (perfume page and «Los más elegidos» cards): same list markup, without the CSS module.
const noteChips = { PerfumeNoteChips: ({ notes }) => React.createElement('ul', { 'aria-label': 'Notas olfativas destacadas' }, notes.map(note => React.createElement('li', { key: note.label }, note.label))) };
// Mates-section characteristic chips: same list markup, without the CSS module.
const featureChips = { MateFeatureChips: ({ features }) => React.createElement('ul', { 'aria-label': 'Características' }, features.map(feature => React.createElement('li', { key: feature }, feature))) };
export const analyticsRenderStubs = {
  '@/lib/brand': brandConfig,
  '@/lib/products/color-swatch': colorSwatch,
  '@/lib/catalog/card-photo-framing': cardPhotoFraming,
  '@/lib/images/photo-background': photoBackground,
  '@/lib/catalog/product-presentation': productPresentation,
  '@/components/perfume-note-chips': noteChips,
  './perfume-note-chips': noteChips,
  '@/components/mate-feature-chips': featureChips,
  '@/lib/catalog/mate-card-features': mateCardFeatures,
  '@/lib/catalog/matero-taxonomy': materoTaxonomy,
  './product-card.module.css': { default: {} },
  './cart.module.css': { default: {} },
  '@/components/analytics-view': { AnalyticsView: () => null },
  '@/lib/catalog/purchase-funnel-client': { countFunnelStep: () => {}, countProductView: () => {}, countOrderPlaced: () => {}, countStockInquiry: () => {}, countArrival: () => {}, countCartAdd: () => {} },
  '@/lib/analytics/client': { analyticsItem, track: () => false, trackCreatedOrder: async () => {} },
};
