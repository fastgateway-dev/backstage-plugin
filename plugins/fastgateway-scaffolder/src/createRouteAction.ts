import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
import { Config } from '@backstage/config';
import fetch from 'node-fetch';
import { stringifyEntityRef } from '@backstage/catalog-model';

export interface CreateRouteActionDeps {
  config: Config;
  resolveUserPat: (userEntityRef: string) => Promise<string | null>;
}

export function createRouteAction(deps: CreateRouteActionDeps) {
  const baseUrl = deps.config.getString('fastgateway.baseUrl').replace(/\/+$/, '') + '/api/v1';
  const deepLinkBaseUrl =
    deps.config.getOptionalString('fastgateway.deepLinkBaseUrl') ??
    deps.config.getString('fastgateway.baseUrl');

  return createTemplateAction({
    id: 'fastgateway:route:create',
    description: 'Creates a FastGateway HTTP route (submits for approval).',
    schema: {
      input: z => z.object({
        projectId: z.string(),
        domainId: z.string(),
        routeName: z.string(),
        teamId: z.string(),
        pathType: z.enum(['Exact', 'Prefix', 'RegularExpression']).default('Prefix'),
        pathValue: z.string(),
        backendService: z.string(),
        backendNamespace: z.string(),
        backendPort: z.number().int().positive(),
        description: z.string().optional(),
        securityMode: z.enum(['general', 'client']).default('general'),
      }),
      output: z => z.object({
        routeId: z.string(),
        routeUrl: z.string(),
        approvalUrl: z.string(),
      }),
    },
    async handler(ctx) {
      const input = ctx.input;
      if (input.securityMode === 'client') {
        throw new Error('securityMode "client" is not supported in v1; use FG UI');
      }
      const userRef = ctx.user?.entity ? stringifyEntityRef(ctx.user.entity) : undefined;
      if (!userRef) {
        throw new Error('FastGateway PAT not configured: action requires a user context');
      }
      const pat = await deps.resolveUserPat(userRef);
      if (!pat) {
        throw new Error(
          `FastGateway PAT not configured for ${userRef}. Connect your FG account in Backstage user settings, then re-run the template.`,
        );
      }

      const body = {
        name: input.routeName,
        description: input.description ?? '',
        teamId: input.teamId,
        protocol: 'http',
        config: {
          routeType: 'backend',
          matches: [{ path: { type: input.pathType, value: input.pathValue } }],
          backends: [
            {
              type: 'kubernetes',
              service: input.backendService,
              namespace: input.backendNamespace,
              port: input.backendPort,
              weight: 100,
            },
          ],
        },
        securityMode: 'general',
      };

      const url = `${baseUrl}/projects/${encodeURIComponent(input.projectId)}/domains/${encodeURIComponent(
        input.domainId,
      )}/routes`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${pat}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`FastGateway returned ${res.status}: ${text}`);
      }
      const created = JSON.parse(text) as { id: string };
      const routeUrl = `${deepLinkBaseUrl}/projects/${input.projectId}/domains/${input.domainId}/routes/${created.id}`;

      ctx.output('routeId', created.id);
      ctx.output('routeUrl', routeUrl);
      ctx.output('approvalUrl', routeUrl);
    },
  });
}
