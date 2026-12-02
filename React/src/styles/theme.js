import { theme as antdThemeApi } from 'antd';
import { colors } from './colors';

export const getAntdTheme = (isDarkMode) => {
  const palette = isDarkMode
    ? colors.dark
    : {
        primary: colors.primary,
        primaryHover: colors.primaryHover,
        accent: colors.accent,
        background: colors.background,
        surface: colors.surface,
        border: colors.border,
        text: colors.text.primary,
        secondaryText: colors.text.secondary,
        disabledText: colors.text.disabled,
        tableHeader: '#f5f7f4',
        tableHover: '#f5f8f3',
      };

  return {
    algorithm: isDarkMode ? antdThemeApi.darkAlgorithm : antdThemeApi.defaultAlgorithm,
    token: {
      colorPrimary: palette.primary,
      colorPrimaryHover: palette.primaryHover,
      colorSuccess: palette.accent,
      colorInfo: palette.primary,
      colorText: palette.text,
      colorTextSecondary: palette.secondaryText,
      colorTextDisabled: palette.disabledText,
      colorBgBase: palette.surface,
      colorBgContainer: palette.surface,
      colorBgElevated: palette.surfaceElevated || palette.surface,
      colorBgLayout: palette.background,
      colorBorder: palette.border,
      colorBorderSecondary: palette.border,
      borderRadius: 10,
      controlHeight: 42,
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
      fontSize: 14,
    },
    components: {
      Button: { fontWeight: 600, borderRadius: 9 },
      Card: { borderRadiusLG: 14, paddingLG: 22 },
      Form: { itemMarginBottom: 16 },
      Input: {
        activeShadow: isDarkMode
          ? '0 0 0 3px rgba(166, 202, 113, 0.22)'
          : '0 0 0 3px rgba(22, 60, 45, 0.12)',
      },
      Menu: { itemBorderRadius: 8, itemHeight: 44 },
      Table: { headerBg: palette.tableHeader, rowHoverBg: palette.tableHover },
    },
  };
};
