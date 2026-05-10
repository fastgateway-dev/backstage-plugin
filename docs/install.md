# Installation

This guide assumes you have a working Backstage app and a running FastGateway instance.

## 1. Install npm packages

```bash
# in packages/app
yarn add @fastgateway/plugin-backstage

# in packages/backend
yarn add @fastgateway/plugin-backstage-backend
yarn add @fastgateway/plugin-backstage-scaffolder
```

## 2. Configure app-config.yaml

See [configuration.md](configuration.md) for all keys. At minimum you need:

```yaml
fastgateway:
  baseUrl: ${FASTGATEWAY_BASE_URL}
  integrationUserToken: ${FASTGATEWAY_INTEGRATION_USER_TOKEN}
  tokenEncryptionKey: ${FASTGATEWAY_TOKEN_ENCRYPTION_KEY}
```

## 3. Wire the backend plugin

Add one line to `packages/backend/src/index.ts`:

```typescript
backend.add(import('@fastgateway/plugin-backstage-backend'));
```

## 4. Wire the frontend plugin

### New frontend system (`createApp({ features: [...] })`)

Import the plugin and add it to the features array:

```typescript
import fastgatewayPlugin from '@fastgateway/plugin-backstage';

const app = createApp({
  features: [
    fastgatewayPlugin,
    // ... other plugins
  ],
});
```

The sidebar page (`/fastgateway`) and user settings card mount automatically.

**Entity tab — manual wiring required (v1 limitation)**

The new Backstage frontend system does not expose a stable `EntityContentBlueprint` API for third-party plugins to inject tabs into EntityPage without customer-side code. You must wire the entity tab yourself via the extension override pattern:

```typescript
// packages/app/src/App.tsx
import { createExtensionOverrides } from '@backstage/frontend-plugin-api';
// See https://backstage.io/docs/frontend-system/architecture/extension-overrides
// for the current recommended approach for your Backstage version.
```

The exact incantation depends on your Backstage version. Full automated entity tab injection is planned for v1.5. Until then, refer to the Backstage docs linked above and open an issue if you need help.

### Legacy frontend system (`createApp` + `<FlatRoutes>`)

```tsx
import {
  FastGatewayPage,
  EntityFastGatewayContent,
  FastGatewayUserSettingsCard,
} from '@fastgateway/plugin-backstage';

// In App.tsx — add a sidebar route:
<Route path="/fastgateway" element={<FastGatewayPage />} />

// In EntityPage.tsx — add a tab for service Components:
<EntityLayout.Route path="/fastgateway" title="Routes">
  <EntityFastGatewayContent />
</EntityLayout.Route>

// In UserSettingsPage — add the PAT card:
<FastGatewayUserSettingsCard />
```

## 5. Wire the scaffolder action

Add the following backend module registration to `packages/backend/src/index.ts`. This is a verbatim copy of what the dev app uses:

```typescript
import { createBackendModule, coreServices } from '@backstage/backend-plugin-api';
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node/alpha';
import { createRouteAction } from '@fastgateway/plugin-backstage-scaffolder';
import nodeFetch from 'node-fetch';

backend.add(
  createBackendModule({
    pluginId: 'scaffolder',
    moduleId: 'fastgateway-actions',
    register(reg) {
      reg.registerInit({
        deps: {
          scaffolder: scaffolderActionsExtensionPoint,
          config: coreServices.rootConfig,
          discovery: coreServices.discovery,
          auth: coreServices.auth,
        },
        async init({ scaffolder, config, discovery, auth }) {
          scaffolder.addActions(
            createRouteAction({
              config,
              resolveUserPat: async _userRef => {
                try {
                  const baseUrl = await discovery.getBaseUrl('fastgateway');
                  const { token } = await auth.getPluginRequestToken({
                    onBehalfOf: await auth.getOwnServiceCredentials(),
                    targetPluginId: 'fastgateway',
                  });
                  const res = await nodeFetch(`${baseUrl}/internal/scaffolder/user-pat`, {
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (!res.ok) return null;
                  const json = (await res.json()) as { token: string };
                  return json.token ?? null;
                } catch {
                  return null;
                }
              },
            }),
          );
        },
      });
    },
  }),
);
```

### Scaffolder PAT limitation (v1)

The `resolveUserPat` function above runs at backend init time using service-to-service credentials. The call to `/me-token-internal` resolves the integration user's token, not the end user's personal PAT. This means:

- Routes created via templates are submitted under the integration user's identity, not the scaffolding user.
- FastGateway's "submitter cannot self-approve" rule will apply to the integration user, not the template author.

**Workarounds:**

Option A — Pass the PAT directly via template inputs. Have the user provide their FastGateway PAT as a template parameter (mark it `secret: true`) and forward it through the action.

Option B — Implement a custom per-action resolver in your backend module that reads `ctx.user` from the action context and looks up the user's stored PAT from the FastGateway backend plugin's PAT store. This requires additional code not included in v1.

Full per-action user-context resolution is a v1.5 follow-up.

## 6. Add to a software template

```yaml
steps:
  - id: create-route
    name: Create FastGateway route
    action: fastgateway:route:create
    input:
      projectId: ${{ parameters.fgProjectId }}
      domainId: ${{ parameters.fgDomainId }}
      routeName: ${{ parameters.serviceName }}-public
      teamId: ${{ parameters.fgTeamId }}
      pathType: Prefix
      pathValue: /${{ parameters.serviceName }}
      backendService: ${{ parameters.serviceName }}
      backendNamespace: ${{ parameters.namespace }}
      backendPort: ${{ parameters.port }}
```

The action submits the route for approval. It does not deploy directly; FastGateway's approval workflow applies.

## Security model

### Integration token

The `integrationUserToken` is a FastGateway API token used server-side to list routes on behalf of all Backstage users. It must have Viewer access on every project in `clusterMappings`. Treat it as a privileged service credential — inject it via environment variable (`FASTGATEWAY_INTEGRATION_TOKEN`) and never commit it to source control.

### Access gates (v1)

v1 uses Backstage's own user authentication as the sole access control gate. Any logged-in Backstage user can enumerate routes across all projects configured in `clusterMappings` by querying the backend. There is no per-project or per-entity permission check. Full Backstage permission framework integration (gating on `fastgatewayRoutesReadPermission` and `fastgatewayApprovalsApprovePermission`) is planned for v1.5.

Recommended posture: only configure `clusterMappings` for FastGateway projects whose route metadata (names, service targets, domain URLs) is acceptable to expose to all users in your Backstage instance.

### PAT encryption and key rotation

User PATs are stored AES-256-GCM encrypted under `tokenEncryptionKey`. If the key is rotated, all stored rows become unreadable — users will see "token not configured" and must re-enter their PAT. Until `key_version`-based rotation ships in v1.5, key rotation = `DELETE FROM fg_user_tokens`.

### Scaffolder PAT resolution

The internal endpoint used by the scaffolder (`/internal/scaffolder/user-pat`) is restricted to service-to-service tokens (Backstage plugin auth). Regular browser sessions cannot call it directly. See the "Scaffolder PAT limitation" note in step 5 above for the full v1 trust model.

## 7. Verify

See [development.md](development.md) for how to run the dev app locally and confirm everything is wired.
