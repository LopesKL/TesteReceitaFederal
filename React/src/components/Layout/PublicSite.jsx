import { useState } from 'react';
import { ArrowRightOutlined, CloseOutlined, HeartFilled, HeartOutlined, MenuOutlined, RadarChartOutlined } from '@ant-design/icons';
import { Badge, Button } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ThemeToggle } from '@components/UI';
import { getStoredFavorites } from '@services/cashbackPreferences';

export function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><RadarChartOutlined /></span>;
}

function BrandLink({ className = 'brand', to = '/', onClick }) {
  return (
    <Link className={className} to={to} aria-label="Cashback Radar, início" onClick={onClick}>
      <BrandMark />
      <span className="brand-type">cashback<span>radar</span></span>
    </Link>
  );
}

export function PublicHeader({
  page,
  favoriteCount,
  favoritesOnly = false,
  showFavorites = true,
  onToggleFavorites,
  onExplore,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [storedFavoriteCount] = useState(() => getStoredFavorites().length);
  const navigate = useNavigate();
  const location = useLocation();
  const closeMobileMenu = () => setMobileMenuOpen(false);
  const sectionPath = (id) => (location.pathname === '/'
    ? { pathname: '/', search: location.search, hash: `#${id}` }
    : `/#${id}`);
  const favoriteAction = () => {
    closeMobileMenu();
    if (onToggleFavorites) onToggleFavorites();
    else navigate('/?favorites=1#stores');
  };
  const exploreAction = () => {
    closeMobileMenu();
    if (onExplore) onExplore();
    else navigate('/#stores');
  };

  const navLinks = [
    { label: 'Lojas', to: sectionPath('stores') },
    { label: 'Comparador', to: sectionPath('comparison') },
    { label: 'Histórico', to: sectionPath('history') },
    { label: 'Como funciona', to: '/como-funciona', page: 'how' },
    { label: 'FAQ', to: '/faq', page: 'faq' },
  ];

  return (
    <header className="site-header">
      <BrandLink onClick={closeMobileMenu} />

      <Button
        className="mobile-menu-toggle"
        type="primary"
        aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
        aria-expanded={mobileMenuOpen}
        icon={mobileMenuOpen ? <CloseOutlined /> : <MenuOutlined />}
        onClick={() => setMobileMenuOpen((open) => !open)}
      />

      <nav className={`main-nav${mobileMenuOpen ? ' is-open' : ''}`} aria-label="Navegação principal">
        {navLinks.map(({ label, to, page: targetPage }) => (
          <Link
            key={label}
            to={to}
            aria-current={targetPage && page === targetPage ? 'page' : undefined}
            onClick={closeMobileMenu}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="header-actions">
        <ThemeToggle />
        {showFavorites && (
          <Badge count={favoriteCount ?? storedFavoriteCount} size="small" offset={[-4, 4]}>
            <Button
              className={`favorite-nav${favoritesOnly ? ' is-active' : ''}`}
              type="text"
              icon={favoritesOnly ? <HeartFilled /> : <HeartOutlined />}
              onClick={favoriteAction}
            >
              Favoritas
            </Button>
          </Badge>
        )}
        <Button className="header-cta" type="primary" onClick={exploreAction}>
          Explorar lojas <ArrowRightOutlined />
        </Button>
      </div>
    </header>
  );
}

export function PublicFooter({ disclaimer }) {
  return (
    <footer className="site-footer">
      <BrandLink className="brand footer-brand" />
      <p>Compare melhor. Compre com mais clareza.</p>
      <div className="footer-links">
        <Link to="/#stores">Explorar lojas</Link>
        <Link to="/#comparison">Comparador</Link>
        <Link to="/#history">Histórico</Link>
      </div>
      {disclaimer && <p className="footer-disclaimer">{disclaimer}</p>}
      <span className="footer-copyright">© 2026 Cashback Radar · Projeto demonstrativo</span>
    </footer>
  );
}
