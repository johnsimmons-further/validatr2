declare module "@adobe/aio-lib-analytics" {
  interface AnalyticsCoreAPI {
    getCollections(options?: Record<string, any>): Promise<{ body: any }>;
    getDimensions(rsid: string, options?: Record<string, any>): Promise<{ body: any }>;
    getMetrics(rsid: string, options?: Record<string, any>): Promise<{ body: any }>;
    getReport(body: Record<string, any>): Promise<{ body: any }>;
    getCurrentUser(): Promise<{ body: any }>;
    getUsers(options?: Record<string, any>): Promise<{ body: any }>;
  }

  function init(
    companyId: string,
    apiKey: string,
    token: string,
  ): Promise<AnalyticsCoreAPI>;

  export default { init };
}
