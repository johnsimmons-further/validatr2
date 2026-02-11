import * as aa from "../clients/aa-client.js";
import * as cja from "../clients/cja-client.js";
import { innerJoin } from "../utils/transforms.js";
import type {
  MetricMapping,
  DimensionMapping,
  PlatformItem,
  ValidatrConfig,
} from "../types.js";

const EXCLUDED_DIMENSIONS = new Set([
  "daterangehour",
  "daterangeminute",
  "daterangemonth",
  "daterangequarter",
  "daterangeweek",
  "daterangeyear",
  "domain",
  "javascriptversion",
  "useragent",
]);

/**
 * Derive an AA-equivalent ID from a CJA dimension ID.
 * CJA dimensions look like "variables/some.schema.path.pagename"
 * We extract the last segment after the final dot and lowercase it.
 * Equivalent to R: tolower(str_extract(id, "[^.]+$"))
 */
function deriveDimAAId(cjaId: string): string {
  const parts = cjaId.split(".");
  return (parts[parts.length - 1] || cjaId).toLowerCase();
}

/**
 * Derive an AA-equivalent ID from a CJA metric ID.
 * 1. Strip ".value" suffix
 * 2. Strip "_experience.analytics.eventNNtoN." prefix pattern
 * Equivalent to R:
 *   str_replace(id, ".value","")
 *   str_replace(aa_id, "_experience.analytics.event[0-9]*to[0-9]*.","")
 */
function deriveMetAAId(cjaId: string): string {
  let id = cjaId.replace(".value", "");
  id = id.replace(/_experience\.analytics\.event\d+to\d+\./, "");
  return id;
}

export interface LookupResult {
  metricLookup: MetricMapping[];
  dimensionLookup: DimensionMapping[];
}

export async function buildLookups(config: ValidatrConfig): Promise<LookupResult> {
  // Pull AA dimensions and metrics
  const aaDims = await aa.getDimensions(config.rsid);
  const aaMets = await aa.getMetrics(config.rsid);

  // Pull CJA dimensions and metrics
  const cjaDims = await cja.getDimensions(config.dvid);
  const cjaMets = await cja.getMetrics(config.dvid);

  // Transform CJA items to include derived AA IDs
  const cjaDimsWithAAId = cjaDims.map((d) => ({
    ...d,
    aa_id: deriveDimAAId(d.id),
  }));

  const cjaMetsWithAAId = cjaMets.map((m) => ({
    ...m,
    aa_id: deriveMetAAId(m.id),
  }));

  // Inner join: AA dimensions ↔ CJA dimensions (by AA id)
  const dimJoined = innerJoin(
    aaDims,
    cjaDimsWithAAId,
    (l: PlatformItem) => l.id.toLowerCase(),
    (r) => r.aa_id,
  );

  const dimensionLookup: DimensionMapping[] = dimJoined
    .filter((d) => !EXCLUDED_DIMENSIONS.has(d.aa_id))
    .map((d) => ({
      aa_id: aaDims.find((a) => a.id.toLowerCase() === d.aa_id)?.id || d.aa_id,
      aa_name: d.name,
      cja_id: d.id,
      cja_name: cjaDimsWithAAId.find((c) => c.aa_id === d.aa_id)?.name || d.name,
    }));

  // Inner join: AA metrics ↔ CJA metrics (by AA id)
  const metJoined = innerJoin(
    aaMets,
    cjaMetsWithAAId,
    (l: PlatformItem) => l.id,
    (r) => r.aa_id,
  );

  const metricLookup: MetricMapping[] = metJoined.map((m) => ({
    aa_id: m.id,
    aa_name: aaMets.find((a) => a.id === m.aa_id)?.name || m.name,
    cja_id: cjaMetsWithAAId.find((c) => c.aa_id === m.id)?.id || m.id,
    cja_name: cjaMetsWithAAId.find((c) => c.aa_id === m.id)?.name || m.name,
  }));

  return { metricLookup, dimensionLookup };
}
