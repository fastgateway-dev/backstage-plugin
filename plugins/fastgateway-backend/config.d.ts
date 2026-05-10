export interface Config {
  fastgateway?: {
    /**
     * Base URL of the FastGateway API (no trailing slash).
     * Example: https://fastgateway.acme.internal
     * @visibility frontend
     */
    baseUrl: string;

    /**
     * URL used for deep-links from Backstage to the FastGateway UI.
     * Defaults to baseUrl when omitted.
     * @visibility frontend
     */
    deepLinkBaseUrl?: string;

    /**
     * API token of the integration user. Used for read paths.
     * Must be set via env var; never commit literal values.
     * @visibility secret
     */
    integrationUserToken: string;

    /**
     * 32-byte hex string used to encrypt per-user PATs at rest (AES-256-GCM).
     * Must be set via env var.
     * @visibility secret
     */
    tokenEncryptionKey: string;

    /**
     * Mapping from Backstage cluster names (as configured in the kubernetes
     * plugin) to FastGateway project IDs.
     */
    clusterMappings?: {
      clusterName: string;
      projectId: string;
    }[];

    request?: {
      /** Per-request timeout in ms. Default 5000. */
      timeoutMs?: number;
      /** Number of automatic retries on 5xx/timeout. Default 1. */
      retries?: number;
    };
  };
}
