import { ClusterMapper } from './ClusterMapper';

describe('ClusterMapper', () => {
  it('returns the project for a known cluster', () => {
    const m = new ClusterMapper([
      { clusterName: 'prod', projectId: 'p1' },
      { clusterName: 'staging', projectId: 'p2' },
    ]);
    expect(m.projectIdFor('prod')).toBe('p1');
    expect(m.projectIdFor('staging')).toBe('p2');
  });

  it('returns undefined for unmapped cluster', () => {
    const m = new ClusterMapper([{ clusterName: 'prod', projectId: 'p1' }]);
    expect(m.projectIdFor('dev')).toBeUndefined();
  });

  it('throws on duplicate cluster names in config', () => {
    expect(() => new ClusterMapper([
      { clusterName: 'prod', projectId: 'p1' },
      { clusterName: 'prod', projectId: 'p2' },
    ])).toThrow(/duplicate/i);
  });

  it('mappedClusterNames returns the configured names', () => {
    const m = new ClusterMapper([
      { clusterName: 'a', projectId: 'p1' },
      { clusterName: 'b', projectId: 'p2' },
    ]);
    expect(m.mappedClusterNames().sort()).toEqual(['a', 'b']);
  });
});
