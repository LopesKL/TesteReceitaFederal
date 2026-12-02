/* eslint react-refresh/only-export-components: off -- This module exports route configuration, not UI components. */
import { lazy } from 'react';
import {
  BankOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CreditCardOutlined,
  DashboardOutlined,
  DollarOutlined,
  FallOutlined,
  FundOutlined,
  SettingOutlined,
} from '@ant-design/icons';

const Finance = lazy(() => import('@pages/Home'));

/** Rotas do painel financeiro local. Cada seção compartilha o mesmo estado. */
export const defaultRoutes = [
  { key: '/', icon: <DashboardOutlined />, label: 'Visão geral', element: Finance, roles: [], auth: false },
  { key: '/receitas', icon: <DollarOutlined />, label: 'Receitas', element: Finance, roles: [], auth: false },
  { key: '/despesas', icon: <FallOutlined />, label: 'Despesas', element: Finance, roles: [], auth: false },
  { key: '/parcelamentos', icon: <CreditCardOutlined />, label: 'Parcelamentos', element: Finance, roles: [], auth: false },
  { key: '/planejamento', icon: <CalendarOutlined />, label: 'Planejamento', element: Finance, roles: [], auth: false },
  { key: '/investimentos', icon: <FundOutlined />, label: 'Investimentos', element: Finance, roles: [], auth: false },
  { key: '/contas', icon: <BankOutlined />, label: 'Contas e cartões', element: Finance, roles: [], auth: false },
  { key: '/relatorios', icon: <BarChartOutlined />, label: 'Relatórios', element: Finance, roles: [], auth: false },
  { key: '/configuracoes', icon: <SettingOutlined />, label: 'Configurações', element: Finance, roles: [], auth: false },
];

export const generateRoutes = (routes, RouteWrapper) => routes.map((route) => ({
  path: route.key,
  element: <RouteWrapper {...route} />,
}));
