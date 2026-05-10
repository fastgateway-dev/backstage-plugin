import React, { useEffect, useState, useCallback } from 'react';
import { Box, Button, Card, CardContent, CardHeader, Typography } from '@material-ui/core';
import RefreshIcon from '@material-ui/icons/Refresh';
import { useEntity } from '@backstage/plugin-catalog-react';
import { useApi } from '@backstage/frontend-plugin-api';
import { Progress, EmptyState } from '@backstage/core-components';
import { fastgatewayApiRef } from '../../api/refs';
import type { EntityRoutesResponse, MatchedRoute } from '@fastgateway/plugin-backstage-common';
import { useDiscovery } from './useDiscovery';
import { RouteRow } from './RouteRow';

export function EntityRoutesCard() {
  const { entity } = useEntity();
  const fg = useApi(fastgatewayApiRef);
  const discovery = useDiscovery(entity);
  const [data, setData] = useState<EntityRoutesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [info, setInfo] = useState<{ deepLinkBaseUrl: string } | null>(null);

  const fetchRoutes = useCallback(async () => {
    if (discovery.tuples.length === 0) {
      setData({ matched: [], clusters: [], tuplesTried: [] });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [routes, infoResp] = await Promise.all([
        fg.listEntityRoutes(discovery.tuples),
        fg.getInfo(),
      ]);
      setData(routes);
      setInfo({ deepLinkBaseUrl: infoResp.deepLinkBaseUrl });
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [fg, discovery.tuples]);

  useEffect(() => {
    if (!discovery.loading) void fetchRoutes();
  }, [fetchRoutes, discovery.loading]);

  if (discovery.loading || loading) return <Progress />;
  if (error) {
    return (
      <Card>
        <CardHeader title="FastGateway Routes" />
        <CardContent>
          <Typography color="error">{error.message}</Typography>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.matched.length === 0) {
    let description: React.ReactNode;
    if (discovery.emptyReason === 'PARTIAL_ANNOTATIONS') {
      description = (
        <Typography variant="body2">
          You set some <code>fastgateway.io/*</code> annotations but not all three. Set
          <code> project-id</code>, <code>backend-namespace</code>, and <code>backend-service</code> together.
        </Typography>
      );
    } else {
      description = (
        <Typography variant="body2">
          No FastGateway routes found for this component. Either ensure your service is registered with the
          Kubernetes plugin and your platform team has mapped its cluster to a FastGateway project, or add
          <code> fastgateway.io/project-id</code>, <code>fastgateway.io/backend-namespace</code>, and
          <code> fastgateway.io/backend-service</code> to <code>catalog-info.yaml</code>.
        </Typography>
      );
    }
    return (
      <Card>
        <CardHeader title="FastGateway Routes" />
        <CardContent>
          <EmptyState missing="data" title="No routes" description={description} />
          {data && data.clusters && data.clusters.some(c => c.error) && (
            <Box mt={2}>
              {data.clusters.filter(c => c.error).map(c => (
                <Typography key={c.name} variant="caption" color="textSecondary" display="block">
                  ⚠ {c.name}: {c.error}
                </Typography>
              ))}
            </Box>
          )}
        </CardContent>
      </Card>
    );
  }

  const byCluster = new Map<string, MatchedRoute[]>();
  for (const m of data.matched) {
    const key = m.matchedTuple.clusterName ?? '(direct)';
    if (!byCluster.has(key)) byCluster.set(key, []);
    byCluster.get(key)!.push(m);
  }

  return (
    <Card>
      <CardHeader
        title="FastGateway Routes"
        subheader={`${data.matched.length} route${data.matched.length === 1 ? '' : 's'}`}
        action={
          <Button onClick={fetchRoutes} startIcon={<RefreshIcon />} size="small">Refresh</Button>
        }
      />
      <CardContent>
        {Array.from(byCluster.entries()).map(([cluster, routes]) => (
          <Box key={cluster} mb={2}>
            {byCluster.size > 1 && (
              <Typography variant="overline" color="textSecondary">{cluster}</Typography>
            )}
            {routes.map(route => (
              <RouteRow
                key={`${route.id}:${route.matchRole}`}
                route={route}
                deepLinkBaseUrl={info?.deepLinkBaseUrl ?? ''}
                onChanged={fetchRoutes}
              />
            ))}
          </Box>
        ))}
      </CardContent>
    </Card>
  );
}
