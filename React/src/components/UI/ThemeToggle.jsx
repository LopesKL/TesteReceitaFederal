import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useColorScheme } from '@hooks/colorScheme';

const ThemeToggle = ({ className = '' }) => {
  const { isDarkMode, toggleColorScheme } = useColorScheme();
  const label = isDarkMode ? 'Ativar tema claro' : 'Ativar tema escuro';

  return (
    <Button
      className={`theme-toggle ${className}`.trim()}
      type="text"
      shape="circle"
      aria-label={label}
      aria-pressed={isDarkMode}
      title={label}
      icon={isDarkMode ? <SunOutlined /> : <MoonOutlined />}
      onClick={toggleColorScheme}
    />
  );
};

export default ThemeToggle;
