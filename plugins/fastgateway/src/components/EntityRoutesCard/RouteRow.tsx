import { Box, IconButton, Link, Typography } from '@material-ui/core';
import OpenInNewIcon from '@material-ui/icons/OpenInNew';
import { StatusOK, StatusPending, StatusError, StatusWarning } from '@backstage/core-components';
import type { MatchedRoute } from '@fastgateway/plugin-backstage-common';
import { RoleBadge } from './RoleBadge';
import { ApprovalButton } from '../ApprovalButton/ApprovalButton';

function StatusIndicator({ status }: { status: MatchedRoute['status'] }) {
  if (status === 'active') return <StatusOK />;
  if (status === 'rejected') return <StatusError />;
  if (status.startsWith('pending') || status === 'approved') return <StatusPending />;
  return <StatusWarning />;
}

export function RouteRow({
  route,
  deepLinkBaseUrl,
  onChanged,
}: {
  route: MatchedRoute;
  deepLinkBaseUrl: string;
  onChanged: () => void;
}) {
  const fgUrl = `${deepLinkBaseUrl}/projects/${route.projectId ?? ''}/domains/${route.domainId}/routes/${route.id}`;
  return (
    <Box display="flex" alignItems="center" py={1} style={{ gap: 8 }}>
      <StatusIndicator status={route.status} />
      <Box flex={1}>
        <Typography variant="body1">{route.name}</Typography>
        <Typography variant="caption" color="textSecondary">
          {route.domainHostname ?? route.domainId} · {route.status}
        </Typography>
      </Box>
      <RoleBadge role={route.matchRole} weight={route.matchWeight} />
      {route.pendingApproval && <ApprovalButton route={route} onChanged={onChanged} />}
      <IconButton size="small" component={Link} href={fgUrl} target="_blank" aria-label="View in FastGateway">
        <OpenInNewIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}
