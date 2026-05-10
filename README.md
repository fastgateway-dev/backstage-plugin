# FastGateway Backstage Plugin

Surface FastGateway routes, approvals, and self-service route creation inside your Backstage developer portal.

This repository contains four npm packages, all Apache-licensed:

| Package | Runs in | Purpose |
|---|---|---|
| `@fastgateway/plugin-backstage` | Backstage frontend | Entity tab content, sidebar page, user-settings card |
| `@fastgateway/plugin-backstage-backend` | Backstage backend | Proxies calls to FastGateway, stores per-user PATs encrypted |
| `@fastgateway/plugin-backstage-common` | Both | Shared TypeScript types and constants |
| `@fastgateway/plugin-backstage-scaffolder` | Backstage backend | `fastgateway:route:create` scaffolder action for software templates |

## What it does

- **Discovery** — Find FastGateway routes that target a service. Reuses Backstage's Kubernetes plugin to map the Component to a `(cluster, namespace, service)` tuple, then queries FastGateway. Falls back to explicit `fastgateway.io/*` annotations on `catalog-info.yaml` when the Kubernetes plugin isn't available.
- **Approval** — Approvers can approve or reject pending FastGateway approval stages directly from Backstage. Audit log records the real Backstage user; FastGateway's "submitter cannot self-approve" rule and per-stage permissions are enforced exactly as in FastGateway's UI.
- **Day-0 provisioning** — Software templates can include a `fastgateway:route:create` step that submits a route for approval as part of scaffolding a new service.

## Architecture

```
┌────────────────────────────────────────────────────────────────┐
│ Customer's Backstage deployment                                │
│                                                                │
│  ┌─────────────────────┐     ┌──────────────────────────┐     │
│  │ Backstage frontend  │────▶│ Backstage backend        │     │
│  │   - entity tab      │     │   - integration token    │     │
│  │   - sidebar page    │     │   - encrypted user PATs  │     │
│  │   - user settings   │     │   - FG client + cluster  │     │
│  └─────────────────────┘     │     mapping              │     │
│                              └────────────┬─────────────┘     │
└──────────────────────────────────────────────┼─────────────────┘
                                               │ HTTPS
                                               │ Bearer <token>
                                               ▼
                            ┌──────────────────────────┐
                            │ FastGateway              │
                            └──────────────────────────┘
```

## Quick start

```bash
yarn add @fastgateway/plugin-backstage           # in packages/app
yarn add @fastgateway/plugin-backstage-backend   # in packages/backend
yarn add @fastgateway/plugin-backstage-scaffolder # in packages/backend
```

Then:

1. Create a `backstage-integration` user in FastGateway with the Viewer preset on every project Backstage should expose. Generate an API token for it.
2. Configure `app-config.yaml` (see [docs/configuration.md](docs/configuration.md)).
3. Wire the plugin into your app (see [docs/install.md](docs/install.md)).

## Annotations

If you use Backstage's Kubernetes plugin, no FastGateway-specific annotation is required — discovery is automatic. If you don't, add to `catalog-info.yaml`:

```yaml
metadata:
  annotations:
    fastgateway.io/project-id: <fg-project-uuid>
    fastgateway.io/backend-namespace: <k8s-namespace>
    fastgateway.io/backend-service: <k8s-service-name>
```

All three are required when used; partial annotations are rejected with a clear UI error.

## Security model

- **Integration token is privileged.** The `integrationUserToken` is a FastGateway API token with Viewer access on all configured projects. Guard it as you would a service account credential; do not commit it to source control. Use `FASTGATEWAY_INTEGRATION_TOKEN` env var or Backstage's secret injection.
- **v1 relies on Backstage user authentication as the only access gate.** Any logged-in Backstage user can enumerate routes for all projects listed in `clusterMappings` by querying the `/entity-routes` endpoint. There is no per-entity or per-project permission check in v1. See the "For v1.5" comments in `handlers.ts` for the wiring plan.
- **Encryption key is the only at-rest protection.** PATs stored in `fg_user_tokens` are AES-256-GCM encrypted using `tokenEncryptionKey`. If this key is compromised, all stored PATs are exposed. Rotating the key requires deleting all rows in `fg_user_tokens` (users will need to re-paste their PATs) until `key_version`-based rotation ships in v1.5.
- **Recommended deploy posture:** only list `clusterMappings` for FastGateway projects whose route metadata (names, service targets, domain URLs) is acceptable to surface to all Backstage users in your organisation.

## Known limitations (v1)

- **Entity tab wiring is manual.** Backstage's new frontend system requires customers to add the FastGateway entity tab via an `EntityPage` extension override. See [docs/install.md](docs/install.md) for the snippet.
- **Sidebar tabs are placeholders.** The "My Approvals" and "Routes" tabs in the sidebar are link-only in v1; the full server-side aggregation is a v1.5 follow-up.
- **Scaffolder per-user PAT resolution.** The action wires the on-behalf-of pattern but runs at backend init. For full per-user resolution, see the limitation note in [docs/install.md](docs/install.md).
- **Single FastGateway instance per Backstage app.** Multi-instance support is a v1.5 follow-up.
- **Apache 2.0** licensed. Plugin is open source even when used with FastGateway Enterprise.

## Repository layout

```
fastgateway-backstage/
├── plugins/
│   ├── fastgateway/                  # frontend
│   ├── fastgateway-backend/          # backend
│   ├── fastgateway-common/           # shared types
│   └── fastgateway-scaffolder/       # scaffolder action
├── packages/
│   └── app/                          # dev Backstage app for testing
├── docs/
│   ├── install.md
│   ├── configuration.md
│   └── development.md
└── README.md
```

## Documentation

- [Installation](docs/install.md) — wire the plugin into your Backstage app
- [Configuration](docs/configuration.md) — every `app-config.yaml` key explained
- [Development](docs/development.md) — running the dev app, contributing

## License

Apache 2.0. See [LICENSE](LICENSE).
