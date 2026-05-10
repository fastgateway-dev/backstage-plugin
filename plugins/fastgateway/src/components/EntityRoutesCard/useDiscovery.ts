import { useEffect, useState } from 'react';
import { useApi } from '@backstage/frontend-plugin-api';
import { kubernetesApiRef } from '@backstage/plugin-kubernetes-react';
import type { Entity } from '@backstage/catalog-model';
import type { ResolvedTuple } from '@fastgateway/plugin-backstage-common';
import {
  ANNOTATION_FG_BACKEND_NAMESPACE,
  ANNOTATION_FG_BACKEND_SERVICE,
  ANNOTATION_FG_PROJECT_ID,
} from '@fastgateway/plugin-backstage-common';

export type EmptyReason = 'NONE' | 'PARTIAL_ANNOTATIONS' | 'NO_DISCOVERY_RESULTS';

export interface DiscoveryResult {
  tuples: ResolvedTuple[];
  loading: boolean;
  error?: Error;
  emptyReason: EmptyReason;
}

export function useDiscovery(entity: Entity): DiscoveryResult {
  const k8s = useApi(kubernetesApiRef);
  const [state, setState] = useState<DiscoveryResult>({
    tuples: [],
    loading: true,
    emptyReason: 'NONE',
  });

  useEffect(() => {
    let cancelled = false;
    const ann = entity.metadata.annotations ?? {};
    const projectAnn = ann[ANNOTATION_FG_PROJECT_ID];
    const nsAnn = ann[ANNOTATION_FG_BACKEND_NAMESPACE];
    const svcAnn = ann[ANNOTATION_FG_BACKEND_SERVICE];

    // Tier 1: explicit annotations win (any present means user is opting in).
    if (projectAnn || nsAnn || svcAnn) {
      if (!projectAnn || !nsAnn || !svcAnn) {
        setState({ tuples: [], loading: false, emptyReason: 'PARTIAL_ANNOTATIONS' });
        return () => { cancelled = true; };
      }
      setState({
        tuples: [{ projectId: projectAnn, namespace: nsAnn, service: svcAnn }],
        loading: false,
        emptyReason: 'NONE',
      });
      return () => { cancelled = true; };
    }

    // Tier 2: K8s plugin discovery. Backend resolves cluster→project from app-config.
    (async () => {
      try {
        const result = await k8s.getObjectsByEntity({ entity });
        if (cancelled) return;
        const tuples: ResolvedTuple[] = [];
        for (const item of result.items ?? []) {
          const clusterName = (item.cluster as { name?: string } | undefined)?.name ?? 'unknown';
          for (const r of item.resources ?? []) {
            if ((r as { type?: string }).type !== 'services') continue;
            for (const svc of ((r as { resources?: unknown[] }).resources ?? []) as Array<{ metadata?: { name?: string; namespace?: string } }>) {
              if (svc.metadata?.name && svc.metadata?.namespace) {
                tuples.push({
                  projectId: '', // backend resolves via cluster mapping
                  namespace: svc.metadata.namespace,
                  service: svc.metadata.name,
                  clusterName,
                });
              }
            }
          }
        }
        const emptyReason: EmptyReason = tuples.length === 0 ? 'NO_DISCOVERY_RESULTS' : 'NONE';
        setState({ tuples, loading: false, emptyReason });
      } catch (e) {
        if (cancelled) return;
        setState({ tuples: [], loading: false, error: e as Error, emptyReason: 'NO_DISCOVERY_RESULTS' });
      }
    })();

    return () => { cancelled = true; };
  }, [entity, k8s]);

  return state;
}
