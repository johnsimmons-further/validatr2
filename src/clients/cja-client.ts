import axios, { type AxiosInstance } from "axios";
import type { PlatformItem } from "../types.js";

const CJA_BASE_URL = "https://cja.adobe.io";

let client: AxiosInstance;

export function initCJAClient(
  token: string,
  apiKey: string,
  orgId: string,
): void {
  client = axios.create({
    baseURL: CJA_BASE_URL,
    headers: {
      Authorization: `Bearer ${token}`,
      "x-api-key": apiKey,
      "x-gw-ims-org-id": orgId,
      "Content-Type": "application/json",
    },
  });
}

export async function getDataviews(): Promise<
  Array<{ id: string; name: string }>
> {
  const { data } = await client.get("/data/dataviews", {
    params: { limit: 100 },
  });
  return (data.content || []).map((dv: any) => ({
    id: dv.id,
    name: dv.name,
  }));
}

export async function getDimensions(dvid: string): Promise<PlatformItem[]> {
  const { data } = await client.get(`/data/dataviews/${dvid}/dimensions`, {
    params: { limit: 1000 },
  });
  return (data.content || []).map((d: any) => ({
    id: d.id,
    name: d.name,
  }));
}

export async function getMetrics(dvid: string): Promise<PlatformItem[]> {
  const { data } = await client.get(`/data/dataviews/${dvid}/metrics`, {
    params: { limit: 1000 },
  });
  return (data.content || []).map((m: any) => ({
    id: m.id,
    name: m.name,
  }));
}

export async function getReport(
  dvid: string,
  dateStart: string,
  dateEnd: string,
  dimension: string,
  metrics: string[],
  top?: number,
  sortDesc?: boolean,
  includeUnspecified?: boolean,
): Promise<Array<{ dimensionValue: string; values: number[] }>> {
  const body = {
    rsid: dvid,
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
      nonesBehavior:
        includeUnspecified === false ? "exclude-nones" : "return-nones",
    },
  };

  const { data } = await client.post("/reports", body);
  const rows = data.rows || [];

  return rows.map((row: any) => ({
    dimensionValue: row.value,
    values: row.data,
  }));
}
