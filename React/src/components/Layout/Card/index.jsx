import { Card as AntCard } from 'antd';

/**
 * Wrapper customizado do Card do Ant Design
 * @param {Object} props
 * @param {string} props.variant - Variante: 'default' | 'borderless' | 'outlined'
 * @param {string} props.size - Tamanho: 'small' | 'default' | 'large'
 * @param {boolean} props.hoverable - Se tem efeito hover
 * @param {React.ReactNode} props.icon - Ícone no título
 * @param {string} props.description - Descrição no título
 * @param {React.ReactNode} props.extra - Conteúdo extra no header
 * @param {React.ReactNode} props.footer - Footer do card
 */
const Card = ({
  variant = 'default',
  size = 'default',
  hoverable = false,
  icon,
  description,
  extra,
  footer,
  title,
  children,
  className,
  style,
  ...rest
}) => {
  const cardTitle = (
    <div className="framework-card__heading">
      <div className="framework-card__title-line">
        {icon && <span className="framework-card__icon">{icon}</span>}
        {title && <span>{title}</span>}
      </div>
      {description && (
        <div className={`framework-card__description${icon ? '' : ' framework-card__description--plain'}`}>
          {description}
        </div>
      )}
    </div>
  );

  return (
    <AntCard
      title={title || icon || description ? cardTitle : undefined}
      extra={extra}
      variant={variant === 'borderless' ? 'borderless' : 'outlined'}
      hoverable={hoverable}
      size={size}
      className={['framework-card', className].filter(Boolean).join(' ')}
      style={style}
      {...rest}
    >
      {children}
      {footer && <div className="framework-card__footer">{footer}</div>}
    </AntCard>
  );
};

export default Card;
