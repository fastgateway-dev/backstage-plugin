import { Page, Header, Content, TabbedLayout } from '@backstage/core-components';
import { MyApprovalsTab } from './MyApprovalsTab';
import { RoutesTab } from './RoutesTab';

export function FastGatewayPage() {
  return (
    <Page themeId="tool">
      <Header title="FastGateway" />
      <Content>
        <TabbedLayout>
          <TabbedLayout.Route path="/" title="My Approvals">
            <MyApprovalsTab />
          </TabbedLayout.Route>
          <TabbedLayout.Route path="/routes" title="Routes">
            <RoutesTab />
          </TabbedLayout.Route>
        </TabbedLayout>
      </Content>
    </Page>
  );
}
