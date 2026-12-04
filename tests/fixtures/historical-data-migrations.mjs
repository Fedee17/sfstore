// Migrations that only fix real imported data (costs, payment dates, store-sale costs). They check production rows
// and refuse to run on an empty test database, so the isolated PostgreSQL suites skip them.
const HISTORICAL_DATA_ONLY = new Set(['202611290005', '202611290006', '202611290007']);

export const isHistoricalDataOnly = entry => HISTORICAL_DATA_ONLY.has(entry.source.split('/').at(-1).split('_')[0]);
