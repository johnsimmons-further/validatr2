import chalk from "chalk";
import * as aa from "../clients/aa-client.js";
import * as cja from "../clients/cja-client.js";
import { leftJoin, round } from "../utils/transforms.js";
import type {
  DimensionMapping,
  DimensionValidationRow,
  ValidatrConfig,
} from "../types.js";

interface DimRow {
  dimName: string;
  dimValue: string;
  people: number;
  events: number;
  matchKey: string;
}

/**
 * Validate dimensions by pulling top values from both AA and CJA,
 * joining on dimension value, computing deltas.
 *
 * Replicates R lines 252-382.
 */
export async function validateDimensions(
  config: ValidatrConfig,
  dimensionLookup: DimensionMapping[],
): Promise<DimensionValidationRow[]> {
  // Collect all AA dimension rows
  const allAARows: (DimRow & { aa_id: string })[] = [];
  // Collect all CJA dimension rows
  const allCJARows: DimRow[] = [];

  // Pull AA dimension data
  for (let i = 0; i < dimensionLookup.length; i++) {
    const mapping = dimensionLookup[i];
    console.log(
      chalk.gray(
        `  AA Dimension ${i + 1}/${dimensionLookup.length}: ${mapping.aa_name}`,
      ),
    );

    try {
      const rows = await aa.getReport(
        config.rsid,
        config.dateStart,
        config.dateEnd,
        mapping.aa_id,
        ["visitors", "occurrences"],
        10,
        true,
        false,
      );

      for (const row of rows) {
        allAARows.push({
          aa_id: mapping.aa_id,
          dimName: mapping.aa_id,
          dimValue: String(row.dimensionValue),
          people: row.values[0] ?? 0,
          events: row.values[1] ?? 0,
          matchKey: (mapping.aa_id + String(row.dimensionValue)).toLowerCase(),
        });
      }
    } catch (err: any) {
      console.log(
        chalk.yellow(
          `    Warning: Failed AA dim ${mapping.aa_name}: ${err.message}`,
        ),
      );
    }
  }

  // Pull CJA dimension data
  for (let i = 0; i < dimensionLookup.length; i++) {
    const mapping = dimensionLookup[i];
    console.log(
      chalk.gray(
        `  CJA Dimension ${i + 1}/${dimensionLookup.length}: ${mapping.cja_name}`,
      ),
    );

    try {
      const rows = await cja.getReport(
        config.dvid,
        config.dateStart,
        config.dateEnd,
        mapping.cja_id,
        ["visitors", "occurrences"],
        15,
        true,
        false,
      );

      for (const row of rows) {
        // Derive AA-equivalent ID from CJA dimension ID for matching key
        // Equivalent to R: tolower(str_extract(DIM_NAME, "[^.]+$"))
        const lastSegment = mapping.cja_id.split(".").pop() || mapping.cja_id;
        allCJARows.push({
          dimName: mapping.cja_id,
          dimValue: String(row.dimensionValue),
          people: row.values[0] ?? 0,
          events: row.values[1] ?? 0,
          matchKey: (lastSegment + String(row.dimensionValue)).toLowerCase(),
        });
      }
    } catch (err: any) {
      console.log(
        chalk.yellow(
          `    Warning: Failed CJA dim ${mapping.cja_name}: ${err.message}`,
        ),
      );
    }
  }

  // Build lookup map from aa_id to dimension mapping
  const dimMap = new Map<string, DimensionMapping>();
  for (const d of dimensionLookup) {
    dimMap.set(d.aa_id, d);
  }

  // Join AA and CJA rows with distinct field names to avoid overwrites
  const aaRowsNamed = allAARows.map((r) => ({
    aa_id: r.aa_id,
    dimValue: r.dimValue,
    aa_people: r.people,
    aa_events: r.events,
    matchKey: r.matchKey,
  }));

  const cjaRowsNamed = allCJARows.map((r) => ({
    cja_dimName: r.dimName,
    cja_dimValue: r.dimValue,
    cja_people: r.people,
    cja_events: r.events,
    cja_matchKey: r.matchKey,
  }));

  const properJoined = leftJoin(
    aaRowsNamed,
    cjaRowsNamed,
    (l) => l.matchKey,
    (r) => r.cja_matchKey,
  );

  const validationRows: DimensionValidationRow[] = properJoined.map((row) => {
    const mapping = dimMap.get(row.aa_id)!;
    const aaPeople = row.aa_people;
    const aaEvents = row.aa_events;
    const cjaPeople = row.cja_people ?? 0;
    const cjaEvents = row.cja_events ?? 0;

    const peopleDelta =
      aaPeople !== 0 ? round(cjaPeople / aaPeople - 1, 3) : 0;
    const eventsDelta =
      aaEvents !== 0 ? round(cjaEvents / aaEvents - 1, 3) : 0;

    return {
      aa_id: mapping.aa_id,
      cja_id: mapping.cja_id,
      aa_name: mapping.aa_name,
      cja_name: mapping.cja_name,
      dimensionValue: row.dimValue,
      aa_uniqueVisitors: aaPeople,
      cja_people: cjaPeople,
      peopleDelta,
      aa_instances: aaEvents,
      cja_events: cjaEvents,
      eventsDelta,
      exceededEventsThreshold:
        Math.abs(eventsDelta) >= config.maxVariance ? 1 : 0,
      exceededPeopleThreshold:
        Math.abs(peopleDelta) >= config.maxVariance ? 1 : 0,
    };
  });

  // Sort descending by events delta
  validationRows.sort((a, b) => b.eventsDelta - a.eventsDelta);

  return validationRows;
}
