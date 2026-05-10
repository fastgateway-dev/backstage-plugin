import { useEffect, useState } from 'react';
import { Link, Typography } from '@material-ui/core';
import { useApi } from '@backstage/frontend-plugin-api';
import { Progress } from '@backstage/core-components';
import { fastgatewayApiRef } from '../../api/refs';

/**
 * v1 surfaces a link to FastGateway. In-Backstage route browsing across
 * projects is a v1.5 follow-up.
 */
export function RoutesTab() {
  const fg = useApi(fastgatewayApiRef);
  const [info, setInfo] = useState<{ deepLinkBaseUrl: string; mappedClusters: string[] } | null>(null);

  useEffect(() => {
    fg.getInfo()
      .then(setInfo)
      .catch(() => setInfo({ deepLinkBaseUrl: '', mappedClusters: [] }));
  }, [fg]);

  if (!info) return <Progress />;
  return (
    <Typography variant="body2">
      Browse routes in FastGateway directly:{' '}
      <Link href={info.deepLinkBaseUrl} target="_blank" rel="noopener noreferrer">
        {info.deepLinkBaseUrl}
      </Link>
      . Detailed in-Backstage browsing is a v1.5 enhancement.
    </Typography>
  );
}
