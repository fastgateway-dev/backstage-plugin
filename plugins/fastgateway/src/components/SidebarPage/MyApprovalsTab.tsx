import { Box, Typography } from '@material-ui/core';

/**
 * v1 ships a placeholder. The dedicated /my-approvals backend endpoint is a
 * v1.5 follow-up — adding it requires either a new FG endpoint or backend
 * aggregation across configured projects. Approve actions today happen on
 * each service's FastGateway Routes entity tab.
 */
export function MyApprovalsTab() {
  return (
    <Box>
      <Typography variant="body1">
        Approve actions are available on each service's <strong>FastGateway Routes</strong> entity tab.
      </Typography>
      <Typography variant="body2" color="textSecondary" style={{ marginTop: 8 }}>
        A unified "My Approvals" view is planned for a future release.
      </Typography>
    </Box>
  );
}
