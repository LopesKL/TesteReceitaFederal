import { useState } from 'react';
import { Avatar, Button, Drawer, Grid, Layout, Menu } from 'antd';
import { MenuOutlined, UserOutlined } from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { defaultRoutes } from '@routes/routes';

const { Header, Sider, Content } = Layout;

const Brand = () => (
  <div className="app-brand">
    <span className="app-brand-mark" aria-hidden="true">f</span>
    <span className="app-brand-copy">
      <span className="app-brand-name">fôlego</span>
      <span className="app-brand-caption">Finanças pessoais</span>
    </span>
  </div>
);

const AuthorizedLayout = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;
  const navigate = useNavigate();
  const location = useLocation();
  const activeRoute = defaultRoutes.find((route) => route.key === location.pathname);
  const selectedKeys = activeRoute ? [activeRoute.key] : [];

  const handleMenuClick = ({ key }) => {
    navigate(key);
    setMobileMenuOpen(false);
  };

  const menuItems = defaultRoutes.map((route) => ({
    key: route.key,
    icon: route.icon,
    label: route.label,
  }));

  const navigation = (
    <Menu
      className="app-menu"
      theme="dark"
      selectedKeys={selectedKeys}
      mode="inline"
      items={menuItems}
      onClick={handleMenuClick}
    />
  );

  return (
    <Layout className="app-shell">
      {!isMobile && (
        <Sider
          className="app-sider"
          collapsible
          collapsed={collapsed}
          collapsedWidth={76}
          width={248}
          onCollapse={setCollapsed}
        >
          <Brand />
          {navigation}
          <div className="app-sider-footer"><span className="sidebar-status-dot" /> Sincronização pelo Firestore</div>
        </Sider>
      )}

      <Layout className="app-main-layout">
        <Header className="app-topbar">
          <div className="app-topbar-leading">
            {isMobile && (
              <Button
                className="app-mobile-trigger"
                type="text"
                aria-label="Abrir navegação"
                icon={<MenuOutlined />}
                onClick={() => setMobileMenuOpen(true)}
              />
            )}
            <div className="app-topbar-heading">
              <span className="app-topbar-title">
                {activeRoute?.label || 'Página não encontrada'}
              </span>
              <span className="app-topbar-caption">Seu dinheiro, com mais clareza</span>
            </div>
          </div>

          <Button type="text" className="app-topbar-account" aria-label="Área pessoal">
            <Avatar className="app-user-avatar" icon={<UserOutlined />} />
            <span className="app-user-name">Meu espaço</span>
          </Button>
        </Header>

        <Content className="app-content">
          <div className="app-content-inner">{children || <Outlet />}</div>
        </Content>
      </Layout>

      {isMobile && (
        <Drawer
          className="app-mobile-drawer"
          title={<Brand />}
          placement="left"
          width={280}
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          styles={{ body: { padding: 0, background: '#153b39' } }}
        >
          {navigation}
          <div className="app-sider-footer"><span className="sidebar-status-dot" /> Sincronização pelo Firestore</div>
        </Drawer>
      )}
    </Layout>
  );
};

export default AuthorizedLayout;
