export interface ClusterMapping {
  clusterName: string;
  projectId: string;
}

export class ClusterMapper {
  private readonly map = new Map<string, string>();

  constructor(mappings: ClusterMapping[]) {
    for (const m of mappings) {
      if (this.map.has(m.clusterName)) {
        throw new Error(`duplicate cluster mapping for "${m.clusterName}"`);
      }
      this.map.set(m.clusterName, m.projectId);
    }
  }

  projectIdFor(clusterName: string): string | undefined {
    return this.map.get(clusterName);
  }

  mappedClusterNames(): string[] {
    return Array.from(this.map.keys());
  }
}
