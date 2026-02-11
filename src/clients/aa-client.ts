import axios from "axios";
import analyticsSDK from "@adobe/aio-lib-analytics";
import type { PlatformItem } from "../types.js";

const DISCOVERY_URL = "https://analytics.adobe.io/discovery/me";

// The SDK returns Swagger response objects with data in .body
interface SwaggerResponse {
  body: any;
}

let sdkClient: any = null;

export async function initAAClient(
  companyId: string,
  apiKey: string,
  token: string,
): Promise<void> {
  sdkClient = await analyticsSDK.init(companyId, apiKey, token);
}

export async function getCompanyId(
  token: string,
  apiKey: string,
): Promise<string> {
  const { data } = await axios.get(DISCOVERY_URL, {
    headers: {
      Authorization: `Bearer ${token}`,
      "x-api-key": apiKey,
    },
  });
  // Returns the first company's globalCompanyId (equivalent to R's get_me()[1,1])
  return data.imsOrgs[0].companies[0].globalCompanyId;
}

export async function getReportSuites(): Promise<
  Array<{ rsid: string; name: string }>
> {
  const res: SwaggerResponse = await sdkClient.getCollections({ limit: 100 });
  return (res.body.content || []).map((rs: any) => ({
    rsid: rs.rsid,
    name: rs.name,
  }));
}

export async function getDimensions(rsid: string): Promise<PlatformItem[]> {
  const res: SwaggerResponse = await sdkClient.getDimensions(rsid);
  return (res.body || []).map((d: any) => ({
    id: d.id.replace("variables/", ""),
    name: d.name,
  }));
}

export async function getMetrics(rsid: string): Promise<PlatformItem[]> {
  const res: SwaggerResponse = await sdkClient.getMetrics(rsid);
  return (res.body || [])
    .map((m: any) => ({
      id: m.id.replace("metrics/", ""),
      name: m.name,
    }))
    .filter(
      (m: PlatformItem) =>
        m.id !== "averagetimespentonpage" && m.id !== "averagevisitdepth",
    );
}

export async function getReport(
  rsid: string,
  dateStart: string,
  dateEnd: string,
  dimension: string,
  metrics: string[],
  top?: number,
  sortDesc?: boolean,
  includeUnspecified?: boolean,
): Promise<Array<{ dimensionValue: string; values: number[] }>> {
  const body = {
    rsid,
    globalFilters: [
      {
        type: "dateRange",
        dateRange: `${dateStart}T00:00:00.000/${dateEnd}T23:59:59.999`,
      },
    ],
    metricContainer: {
      metrics: metrics.map((id, i) => ({
        columnId: String(i),
        id: id.startsWith("metrics/") ? id : `metrics/${id}`,
      })),
    },
    dimension: dimension.startsWith("variables/")
      ? dimension
      : `variables/${dimension}`,
    settings: {
      dimensionSort: sortDesc !== false ? "desc" : "asc",
      limit: top || 400,
      nonesBehavior: includeUnspecified === false ? "exclude-nones" : "return-nones",
    },
  };

  const res: SwaggerResponse = await sdkClient.getReport(body);
  const rows = res.body.rows || [];

  return rows.map((row: any) => ({
    dimensionValue: row.value,
    values: row.data,
  }));
}
