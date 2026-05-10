# Configuration

All FastGateway configuration lives under the `fastgateway` key in `app-config.yaml`. Secret values must be injected via environment variables — never commit literal tokens.

## Keys

### `fastgateway.baseUrl` (required)

The root URL of the FastGateway API. No trailing slash.

```yaml
fastgateway:
  baseUrl: https://fastgateway.acme.internal
```

This value is also sent to the frontend (`@visibility frontend`) so the UI can construct links. If the URL is only reachable from the backend, set `deepLinkBaseUrl` separately.

### `fastgateway.deepLinkBaseUrl` (optional)

URL used when the frontend constructs deep-links into the FastGateway UI. Defaults to `baseUrl` when omitted. Use this when the backend reaches FastGateway on a private DNS name but browsers should use a public URL.

```yaml
fastgateway:
  baseUrl: http://fastgateway.cluster.local   # reachable by backend only
  deepLinkBaseUrl: https://fastgateway.acme.com  # reachable by browsers
```

### `fastgateway.integrationUserToken` (required, secret)

API token of the FastGateway integration user. Used for all read-path requests (route listing, approval lookup) that do not have a user PAT.

**How to generate:**

1. Create a dedicated user in FastGateway (e.g. `backstage-integration`).
2. Assign the Viewer preset on every project that Backstage should expose.
3. Go to the user's profile in the FastGateway UI and generate an API token under Settings > API Tokens.
4. Copy the token value and set it via environment variable.

```yaml
fastgateway:
  integrationUserToken: ${FASTGATEWAY_INTEGRATION_USER_TOKEN}
```

Never grant this user write or approval permissions. It is read-only by design.

### `fastgateway.tokenEncryptionKey` (required, secret)

A 32-byte (64 hex character) key used to encrypt per-user PATs at rest using AES-256-GCM. The backend plugin refuses to start if this key is missing or the wrong length.

**How to generate:**

```bash
openssl rand -hex 32
```

This produces exactly 64 hex characters. Store the output in your secrets manager and inject it via environment variable.

```yaml
fastgateway:
  tokenEncryptionKey: ${FASTGATEWAY_TOKEN_ENCRYPTION_KEY}
```

Rotate this key by re-encrypting all stored PATs before deploying the new key. There is no automated rotation in v1; clear the PAT store (or ask users to re-enter their PATs) when rotating.

### `fastgateway.clusterMappings[]` (required for Kubernetes plugin discovery)

Maps Backstage cluster names (as defined in the Kubernetes plugin's `kubernetes.clusters[].name`) to FastGateway project IDs. When a service Component is found to run on a cluster that appears in this list, the plugin queries FastGateway for routes in the corresponding project.

Each entry has two required fields:

| Field | Type | Description |
|---|---|---|
| `clusterName` | string | Must match exactly the `name` value under `kubernetes.clusters[]` |
| `projectId` | string | FastGateway project UUID |

```yaml
fastgateway:
  clusterMappings:
    - clusterName: prod-us-east
      projectId: 11111111-aaaa-bbbb-cccc-222222222222
    - clusterName: staging
      projectId: 33333333-dddd-eeee-ffff-444444444444
```

If `clusterMappings` is omitted, the Kubernetes plugin discovery path is disabled. Discovery then falls back to `fastgateway.io/*` annotations on `catalog-info.yaml`.

### `fastgateway.request.timeoutMs` (optional)

Per-request timeout in milliseconds for calls from the backend to FastGateway. Default: `5000`.

### `fastgateway.request.retries` (optional)

Number of automatic retries on 5xx responses or timeouts. Default: `1`. Set to `0` to disable retries.

## Complete annotated example

```yaml
fastgateway:
  # FastGateway API root. No trailing slash.
  baseUrl: ${FASTGATEWAY_BASE_URL}

  # Optional: public URL for browser deep-links (omit if same as baseUrl).
  deepLinkBaseUrl: ${FASTGATEWAY_DEEP_LINK_BASE_URL}

  # Read-only integration user token. Set via env var; never commit the literal value.
  integrationUserToken: ${FASTGATEWAY_INTEGRATION_USER_TOKEN}

  # AES-256-GCM key for encrypting per-user PATs. Generate with: openssl rand -hex 32
  tokenEncryptionKey: ${FASTGATEWAY_TOKEN_ENCRYPTION_KEY}

  # Map Backstage cluster names to FastGateway project IDs.
  # Required only when using Kubernetes plugin discovery.
  clusterMappings:
    - clusterName: prod
      projectId: 11111111-aaaa-bbbb-cccc-222222222222

  request:
    timeoutMs: 5000   # default
    retries: 1        # default
```

## Environment variable template

A `.env.local.example` file is included in the repository root. Copy it to `.env.local` and fill in real values for local development:

```bash
cp .env.local.example .env.local
# Edit .env.local with your values
```

The dev app's `app-config.local.yaml` reads these variables automatically when you run `set -a; source .env.local; set +a` before `yarn dev`.
