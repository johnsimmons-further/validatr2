# ValidatR

A CLI tool that compares key metrics and dimensions between an **Adobe Analytics (AA)** report suite and a **Customer Journey Analytics (CJA)** data view. It calculates percentage differences, flags values that exceed a configurable threshold, and exports a styled Excel report.

## Prerequisites

- **Node.js 18+** &mdash; [download here](https://nodejs.org/)
- **Adobe Developer Console project** with OAuth Server-to-Server credentials that have access to both Adobe Analytics and CJA. You'll need:
  - Client ID
  - Client Secret
  - Organization ID (format: `XXXXX@AdobeOrg`)

## Quickstart

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Create a .env file from the template
cp .env.example .env
# Edit .env with your Adobe credentials and settings

# 3. Run the tool
npm start
```

If any values are missing from `.env`, the tool will prompt you for them interactively. You can skip the `.env` file entirely and enter everything at the command line.

## Configuration

All settings can be provided via a `.env` file or entered when prompted. Values in `.env` take priority and skip the prompt.

| Variable | Description | Default |
|---|---|---|
| `ADOBE_CLIENT_ID` | OAuth S2S client ID from Adobe Developer Console | *(required)* |
| `ADOBE_CLIENT_SECRET` | OAuth S2S client secret | *(required)* |
| `ADOBE_ORG_ID` | Your Adobe Org ID (e.g. `XXXXX@AdobeOrg`) | *(required)* |
| `AA_RSID` | Adobe Analytics Report Suite ID | `redhatglobaldtm` |
| `CJA_DVID` | CJA Data View ID | `dv_631a427335eacb59a7a9d496` |
| `DATE_START` | Start of the comparison date range (`YYYY-MM-DD`) | `2025-10-05` |
| `DATE_END` | End of the comparison date range (`YYYY-MM-DD`) | `2025-10-11` |
| `MAX_VARIANCE` | Acceptable variance threshold (e.g. `0.03` = 3%) | `0.03` |
| `CLIENT_NAME` | Client name used in the output filename | `Testing` |

## How It Works

The tool walks you through 5 steps with interactive review checkpoints:

### Step 1 &mdash; Review Report Suites & Data Views

The tool pulls all available AA Report Suites and CJA Data Views and displays them in a table. You confirm that the configured RSID and DVID are correct before continuing.

### Step 2 &mdash; Build Metric & Dimension Lookups

Metrics and dimensions are fetched from both platforms and automatically matched by ID. The tool displays the matched lookups for you to review. If something looks wrong, you can choose **Load override CSV** to supply a corrected mapping file.

### Step 3 &mdash; Validate Metrics

For each matched metric, the tool pulls the total value from both AA and CJA for your date range and calculates:

```
delta = (CJA value / AA value) - 1
```

Metrics where `|delta|` exceeds the threshold are flagged.

### Step 4 &mdash; Validate Dimensions

For each matched dimension, the tool pulls the top 10 values from AA and top 15 from CJA. It compares:

- **Unique Visitors (AA)** vs **People (CJA)**
- **Instances (AA)** vs **Events (CJA)**

Values are joined by dimension value and deltas are calculated the same way as metrics.

### Step 5 &mdash; Generate Excel Deliverable

An `.xlsx` file is saved to the `output/` folder with 5 sheets:

| Sheet | Contents |
|---|---|
| **Overview** | Client name, timestamp, RSID, DVID |
| **Metric Mapping** | How AA metrics map to CJA metrics |
| **Metric Validation** | Side-by-side values with delta and threshold flag |
| **Dimension Mapping** | How AA dimensions map to CJA dimensions |
| **Dimension Validation** | Top dimension values with people/events deltas |

The file is styled with navy headers, green header text, percentage-formatted delta columns, and red highlighting on any row that exceeded the threshold.

The output filename follows the pattern: `{ClientName}{YYYY-MM-DD}.xlsx`

## Project Structure

```
validatr2/
├── package.json
├── tsconfig.json
├── .env.example          # Template — copy to .env
├── .gitignore
├── validatr.r            # Original R script (kept for reference)
├── src/
│   ├── index.ts          # Main entry point / orchestrator
│   ├── config.ts         # Loads .env, prompts for missing values
│   ├── types.ts          # TypeScript interfaces
│   ├── auth/
│   │   └── adobe-auth.ts          # Adobe OAuth S2S token
│   ├── clients/
│   │   ├── aa-client.ts           # Adobe Analytics API
│   │   └── cja-client.ts          # CJA API (custom HTTP)
│   ├── services/
│   │   ├── lookup.ts              # Metric/dimension matching
│   │   ├── metric-validation.ts   # Metric comparison
│   │   └── dimension-validation.ts # Dimension comparison
│   ├── output/
│   │   └── excel-writer.ts        # Excel report generation
│   └── utils/
│       ├── checkpoint.ts          # Interactive review prompts
│       └── transforms.ts          # Join and math helpers
└── output/               # Generated .xlsx files (gitignored)
```

## npm Scripts

| Command | Description |
|---|---|
| `npm start` | Run the tool |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run dev` | Run with file watching (auto-restart on changes) |
| `npm run typecheck` | Type-check without emitting files |

## Troubleshooting

### "Missing required environment variable"
You're missing one of the three required Adobe credentials. Either add them to `.env` or the tool will prompt you.

### Authentication errors (401 / 403)
- Double-check your Client ID, Client Secret, and Org ID in the Adobe Developer Console.
- Make sure your OAuth S2S credentials have the correct product profiles for both Analytics and CJA.
- JWT credentials are deprecated &mdash; this tool requires OAuth Server-to-Server.

### Very few metrics/dimensions matched
The lookup step matches AA and CJA items by deriving a common ID. If your CJA data view uses non-standard schema paths, many items won't auto-match. Use the **Load override CSV** option at the checkpoint to supply a manually corrected mapping. The CSV should have columns: `aa_id`, `aa_name`, `cja_id`, `cja_name`.

### Rate limiting (429 errors)
API calls are made sequentially to minimize rate limit risk. If you still hit limits, wait a few minutes and try again. The tool logs which metric/dimension failed so you can see where it stopped.

### Dimension values don't match between platforms
The tool joins dimension values by exact string match. If AA reports "United States" but CJA reports "US", those won't join. This is a known limitation noted in the original R script &mdash; future versions may add fuzzy matching.

### Barlow font not showing in Excel
The report specifies the Barlow font. If it's not installed on your machine, Excel will fall back to its default font. The data and formatting will still be correct.
