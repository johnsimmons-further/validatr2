import chalk from "chalk";
import { loadConfig } from "./config.js";
import { getAdobeToken } from "./auth/adobe-auth.js";
import * as aa from "./clients/aa-client.js";
import * as cja from "./clients/cja-client.js";
import { buildLookups } from "./services/lookup.js";
import { validateMetrics } from "./services/metric-validation.js";
import { validateDimensions } from "./services/dimension-validation.js";
import { writeExcel } from "./output/excel-writer.js";
import { checkpoint } from "./utils/checkpoint.js";

async function main() {
  console.log(chalk.bold("\n  ValidatR - Adobe Analytics vs CJA Validation\n"));

  // 1. Load config
  const config = await loadConfig();
  console.log(chalk.gray("  Config loaded."));

  // 2. Authenticate with Adobe (OAuth S2S)
  console.log(chalk.gray("  Authenticating with Adobe..."));
  const token = await getAdobeToken(config.adobeClientId, config.adobeClientSecret);
  console.log(chalk.green("  Authenticated.\n"));

  // 3. Get company ID and initialize AA client
  const companyId = await aa.getCompanyId(token, config.adobeClientId);
  await aa.initAAClient(companyId, config.adobeClientId, token);
  console.log(chalk.gray(`  AA Company ID: ${companyId}`));

  // 4. Initialize CJA client
  cja.initCJAClient(token, config.adobeClientId, config.adobeOrgId);

  // 5. Checkpoint: Review RSIDs and DVIDs
  console.log(chalk.bold("\n  Step 1: Review Report Suites & Data Views\n"));

  const rsids = await aa.getReportSuites();
  console.log(chalk.bold("  AA Report Suites:"));
  await checkpoint(
    `Using RSID: "${config.rsid}". Continue?`,
    rsids,
  );

  const dvids = await cja.getDataviews();
  console.log(chalk.bold("\n  CJA Data Views:"));
  await checkpoint(
    `Using DVID: "${config.dvid}". Continue?`,
    dvids,
  );

  // 6. Build lookups
  console.log(chalk.bold("\n  Step 2: Building Metric & Dimension Lookups\n"));
  const { metricLookup, dimensionLookup } = await buildLookups(config);

  console.log(chalk.bold("\n  Metric Lookup:"));
  await checkpoint(
    `Found ${metricLookup.length} matched metrics. Review and continue?`,
    metricLookup,
    { allowOverride: true },
  );

  console.log(chalk.bold("\n  Dimension Lookup:"));
  await checkpoint(
    `Found ${dimensionLookup.length} matched dimensions. Review and continue?`,
    dimensionLookup,
    { allowOverride: true },
  );

  // 7. Metric validation
  console.log(chalk.bold("\n  Step 3: Validating Metrics\n"));
  const metricResults = await validateMetrics(config, metricLookup);

  const metricFlags = metricResults.filter((m) => m.exceededThreshold).length;
  console.log(
    chalk.green(`\n  Metrics complete. ${metricFlags} exceeded ${config.maxVariance * 100}% threshold.\n`),
  );

  // 8. Dimension validation
  console.log(chalk.bold("  Step 4: Validating Dimensions\n"));
  const dimensionResults = await validateDimensions(config, dimensionLookup);

  const dimFlags = dimensionResults.filter((d) => d.exceededEventsThreshold).length;
  console.log(
    chalk.green(`\n  Dimensions complete. ${dimFlags} exceeded ${config.maxVariance * 100}% threshold.\n`),
  );

  // 9. Write Excel deliverable
  console.log(chalk.bold("  Step 5: Generating Excel Deliverable\n"));
  const outputPath = await writeExcel(
    config,
    metricLookup,
    metricResults,
    dimensionLookup,
    dimensionResults,
  );

  console.log(chalk.green.bold(`\n  Deliverable ready: ${outputPath}\n`));
}

main().catch((err) => {
  console.error(chalk.red(`\n  Error: ${err.message}\n`));
  if (err.response?.data) {
    console.error(chalk.red(`  API Response: ${JSON.stringify(err.response.data, null, 2)}`));
  }
  process.exit(1);
});
