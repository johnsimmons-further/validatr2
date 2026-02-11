import chalk from "chalk";
import * as aa from "../clients/aa-client.js";
import * as cja from "../clients/cja-client.js";
import { round } from "../utils/transforms.js";
import type {
  MetricMapping,
  MetricValidationRow,
  ValidatrConfig,
} from "../types.js";

/**
 * Validate metrics by pulling values from both AA and CJA,
 * computing deltas, and flagging those exceeding the threshold.
 *
 * Replicates R lines 159-249.
 */
export async function validateMetrics(
  config: ValidatrConfig,
  metricLookup: MetricMapping[],
): Promise<MetricValidationRow[]> {
  const results: MetricValidationRow[] = [];

  for (let i = 0; i < metricLookup.length; i++) {
    const mapping = metricLookup[i];
    console.log(
      chalk.gray(
        `  Metric ${i + 1}/${metricLookup.length}: ${mapping.aa_name}`,
      ),
    );

    try {
      // Pull AA metric value using daterangeyear dimension (single aggregated row)
      const aaRows = await aa.getReport(
        config.rsid,
        config.dateStart,
        config.dateEnd,
        "daterangeyear",
        [mapping.aa_id],
      );
      const aaValue = aaRows.length > 0 ? aaRows[0].values[0] : 0;

      // Pull CJA metric value
      const cjaRows = await cja.getReport(
        config.dvid,
        config.dateStart,
        config.dateEnd,
        "daterangeyear",
        [mapping.cja_id],
      );
      const cjaValue = cjaRows.length > 0 ? cjaRows[0].values[0] : 0;

      // Calculate delta: (CJA / AA) - 1
      const delta = aaValue !== 0 ? round(cjaValue / aaValue - 1, 3) : 0;
      const exceededThreshold =
        Math.abs(delta) >= config.maxVariance ? 1 : 0;

      results.push({
        aa_id: mapping.aa_id,
        cja_id: mapping.cja_id,
        aa_name: mapping.aa_name,
        cja_name: mapping.cja_name,
        aa_value: aaValue,
        cja_value: cjaValue,
        delta,
        exceededThreshold,
      });
    } catch (err: any) {
      console.log(
        chalk.yellow(`    Warning: Failed for ${mapping.aa_name}: ${err.message}`),
      );
      results.push({
        aa_id: mapping.aa_id,
        cja_id: mapping.cja_id,
        aa_name: mapping.aa_name,
        cja_name: mapping.cja_name,
        aa_value: 0,
        cja_value: 0,
        delta: 0,
        exceededThreshold: 0,
      });
    }
  }

  // Sort descending by delta
  results.sort((a, b) => b.delta - a.delta);

  return results;
}
