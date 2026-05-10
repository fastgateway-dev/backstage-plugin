import { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { TestApiProvider } from '@backstage/test-utils';
import { kubernetesApiRef } from '@backstage/plugin-kubernetes-react';
import type { Entity } from '@backstage/catalog-model';
import { useDiscovery } from './useDiscovery';

function wrap(apis: [unknown, unknown][]) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <TestApiProvider apis={apis as never}>{children}</TestApiProvider>;
  };
}

const baseEntity = (annotations: Record<string, string> = {}): Entity => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Component',
  metadata: { name: 'svc-a', annotations },
  spec: { type: 'service', owner: 'team' },
});

const mockKubernetesApi = (services: { cluster: string; namespace: string; name: string }[]) => ({
  getObjectsByEntity: async () => ({
    items: services.length === 0
      ? []
      : Array.from(new Set(services.map(s => s.cluster))).map(cluster => ({
          cluster: { name: cluster },
          resources: [{
            type: 'services',
            resources: services
              .filter(s => s.cluster === cluster)
              .map(s => ({ metadata: { name: s.name, namespace: s.namespace } })),
          }],
          errors: [],
        })),
  }),
});

describe('useDiscovery', () => {
  it('uses explicit annotations when present (fallback tier wins)', async () => {
    const entity = baseEntity({
      'fastgateway.io/project-id': 'p1',
      'fastgateway.io/backend-namespace': 'ns',
      'fastgateway.io/backend-service': 'svc',
    });
    const { result } = renderHook(() => useDiscovery(entity), {
      wrapper: wrap([[kubernetesApiRef, mockKubernetesApi([{ cluster: 'c', namespace: 'wrong', name: 'wrong' }])]]),
    });
    await waitFor(() => expect(result.current.tuples).toHaveLength(1));
    expect(result.current.tuples[0]).toMatchObject({ projectId: 'p1', namespace: 'ns', service: 'svc' });
  });

  it('falls back to K8s plugin when no fastgateway.io annotations', async () => {
    const entity = baseEntity({ 'backstage.io/kubernetes-id': 'svc-a' });
    const { result } = renderHook(() => useDiscovery(entity), {
      wrapper: wrap([[kubernetesApiRef, mockKubernetesApi([
        { cluster: 'prod', namespace: 'ns1', name: 'svc-a' },
        { cluster: 'staging', namespace: 'ns1', name: 'svc-a' },
      ])]]),
    });
    await waitFor(() => expect(result.current.tuples.length).toBe(2));
    expect(result.current.tuples).toEqual(expect.arrayContaining([
      expect.objectContaining({ namespace: 'ns1', service: 'svc-a', clusterName: 'prod' }),
      expect.objectContaining({ namespace: 'ns1', service: 'svc-a', clusterName: 'staging' }),
    ]));
  });

  it('returns empty tuples and a hint when neither tier resolves', async () => {
    const entity = baseEntity();
    const { result } = renderHook(() => useDiscovery(entity), {
      wrapper: wrap([[kubernetesApiRef, mockKubernetesApi([])]]),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.tuples).toEqual([]);
    expect(result.current.emptyReason).toBe('NO_DISCOVERY_RESULTS');
  });

  it('partial fastgateway.io annotations are rejected', async () => {
    const entity = baseEntity({ 'fastgateway.io/project-id': 'p1' });
    const { result } = renderHook(() => useDiscovery(entity), {
      wrapper: wrap([[kubernetesApiRef, mockKubernetesApi([])]]),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.tuples).toEqual([]);
    expect(result.current.emptyReason).toBe('PARTIAL_ANNOTATIONS');
  });
});
