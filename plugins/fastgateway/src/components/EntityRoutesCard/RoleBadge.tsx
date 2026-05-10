import { Chip } from '@material-ui/core';
import type { MatchRole } from '@fastgateway/plugin-backstage-common';

const COLORS: Record<MatchRole, 'default' | 'primary' | 'secondary'> = {
  primary: 'primary',
  weighted: 'secondary',
  fallback: 'default',
  mirror: 'default',
};

export function RoleBadge({ role, weight }: { role: MatchRole; weight?: number }) {
  const label = role === 'weighted' && typeof weight === 'number' ? `weighted ${weight}%` : role;
  return <Chip size="small" color={COLORS[role]} label={label} />;
}
