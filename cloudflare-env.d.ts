declare module "cloudflare:workers" {
  export const env: Record<string, string | undefined>;
}

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}
