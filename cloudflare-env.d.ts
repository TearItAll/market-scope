declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    /** 網站密碼（`wrangler secret put SITE_PASSWORD` 設定）；正式環境未設定時一律拒絕存取。 */
    SITE_PASSWORD?: string;
    ASSETS?: Fetcher;
  }
}
