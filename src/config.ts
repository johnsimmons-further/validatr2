import dotenv from "dotenv";
import inquirer from "inquirer";
import type { ValidatrConfig, ColorPalette } from "./types.js";

dotenv.config();

const colors: ColorPalette = {
  navy: "#0f0f2a",
  blue: "#095fbf",
  teal: "#11cee9",
  green: "#00f1a1",
  red: "#f63241",
  pink: "#f2bdcd",
  white: "#FFFFFF",
};

/**
 * Prompt the user for a value if it's not set in the environment.
 */
async function promptIfMissing(
  envKey: string,
  promptMessage: string,
  options?: { mask?: boolean; default?: string },
): Promise<string> {
  const val = process.env[envKey];
  if (val) return val;

  const { answer } = await inquirer.prompt([
    {
      type: options?.mask ? "password" : "input",
      name: "answer",
      message: promptMessage,
      default: options?.default,
      mask: options?.mask ? "*" : undefined,
      validate: (input: string) => (input.trim() ? true : "This field is required."),
    },
  ]);
  return answer.trim();
}

export async function loadConfig(): Promise<ValidatrConfig> {
  const adobeClientId = await promptIfMissing(
    "ADOBE_CLIENT_ID",
    "Adobe Client ID:",
  );
  const adobeClientSecret = await promptIfMissing(
    "ADOBE_CLIENT_SECRET",
    "Adobe Client Secret:",
    { mask: true },
  );
  const adobeOrgId = await promptIfMissing(
    "ADOBE_ORG_ID",
    "Adobe Org ID (e.g. XXXXX@AdobeOrg):",
  );
  const rsid = await promptIfMissing(
    "AA_RSID",
    "AA Report Suite ID:",
    { default: "redhatglobaldtm" },
  );
  const dvid = await promptIfMissing(
    "CJA_DVID",
    "CJA Data View ID:",
    { default: "dv_631a427335eacb59a7a9d496" },
  );
  const dateStart = await promptIfMissing(
    "DATE_START",
    "Start date (YYYY-MM-DD):",
    { default: "2025-10-05" },
  );
  const dateEnd = await promptIfMissing(
    "DATE_END",
    "End date (YYYY-MM-DD):",
    { default: "2025-10-11" },
  );
  const maxVarianceStr = await promptIfMissing(
    "MAX_VARIANCE",
    "Max variance threshold (e.g. 0.03 for 3%):",
    { default: "0.03" },
  );
  const clientName = await promptIfMissing(
    "CLIENT_NAME",
    "Client name (used in output filename):",
    { default: "Testing" },
  );

  return {
    adobeClientId,
    adobeClientSecret,
    adobeOrgId,
    rsid,
    dvid,
    dateStart,
    dateEnd,
    maxVariance: parseFloat(maxVarianceStr),
    clientName,
    colors,
  };
}
