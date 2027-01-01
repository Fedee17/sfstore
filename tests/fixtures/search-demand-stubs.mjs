// Store search pages render without request headers or a database: recorded demand is kept here for assertions.
import * as searchDemand from '../../lib/catalog/search-demand.ts';
export const recordedSearchDemand = [];
/** Flip to true to render the page as the owner with an admin session open. */
export const visitor = { admin: false };
/** Totals the catalog pages order by; a test may replace them. */
export const catalogPopularity = { sold: {}, views: {} };
export const searchDemandStubs = {
  '@/services/product-popularity': { getCatalogPopularity: async () => catalogPopularity },
  'next/headers': { headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (test browser)' }) },
  'next/server': { connection: async () => {}, after: callback => callback() },
  '@/lib/catalog/search-demand': searchDemand,
  '@/lib/admin-session': { isAdminVisitor: async () => visitor.admin },
  '@/services/search-demand': { recordSearchDemand: async (term, outcome) => { recordedSearchDemand.push([term, outcome]); } },
};
