import './FinanceCharts.css';

const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const compactCurrency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const colors = ['#176b73', '#d6ae5b', '#328f7d', '#9bb9ad', '#8b9fa5', '#c87962'];

const formatAxisValue = (cents) => compactCurrency.format(cents / 100);

export function CashflowChart({ months = [] }) {
  const data = months.map((month) => ({
    ...month,
    income: Math.max(0, Number(month.income) || 0),
    expenses: Math.max(0, Number(month.expenses) || 0),
  }));
  const maxValue = Math.max(1, ...data.flatMap(({ income, expenses }) => [income, expenses]));
  const chart = { width: 720, height: 250, left: 58, right: 16, top: 18, bottom: 42 };
  const plotWidth = chart.width - chart.left - chart.right;
  const plotHeight = chart.height - chart.top - chart.bottom;
  const step = data.length ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(22, Math.max(8, step * 0.27));
  const gridSteps = 4;

  if (!data.length) {
    return (
      <section className="finance-chart finance-chart--empty" aria-label="Receitas e despesas">
        <p>Adicione lançamentos para comparar receitas e despesas.</p>
      </section>
    );
  }

  return (
    <section className="finance-chart" aria-label="Comparativo de receitas e despesas">
      <div className="finance-chart__legend" aria-hidden="true">
        <span><i className="finance-chart__swatch finance-chart__swatch--income" />Receitas</span>
        <span><i className="finance-chart__swatch finance-chart__swatch--expenses" />Despesas</span>
      </div>
      <div className="finance-chart__canvas">
        <svg
          className="finance-chart__svg"
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          role="img"
          aria-label={`Receitas e despesas em ${data.length} meses`}
          preserveAspectRatio="xMidYMid meet"
        >
          <title>Receitas e despesas por mês</title>
          <desc>
            {data.map(({ label, income, expenses }) =>
              `${label}: receitas ${currency.format(income / 100)}, despesas ${currency.format(expenses / 100)}`
            ).join('. ')}
          </desc>
          {Array.from({ length: gridSteps + 1 }, (_, index) => {
            const y = chart.top + (plotHeight / gridSteps) * index;
            const value = Math.round((maxValue * (gridSteps - index)) / gridSteps);
            return (
              <g key={`grid-${index}`}>
                <line
                  x1={chart.left}
                  x2={chart.width - chart.right}
                  y1={y}
                  y2={y}
                  className="finance-chart__gridline"
                />
                <text x={chart.left - 9} y={y + 4} textAnchor="end" className="finance-chart__axis-label">
                  {formatAxisValue(value)}
                </text>
              </g>
            );
          })}
          {data.map(({ label, income, expenses }, index) => {
            const center = chart.left + step * (index + 0.5);
            const incomeHeight = (income / maxValue) * plotHeight;
            const expenseHeight = (expenses / maxValue) * plotHeight;
            const baseline = chart.top + plotHeight;
            return (
              <g key={`${label}-${index}`}>
                <rect
                  x={center - barWidth - 2}
                  y={baseline - incomeHeight}
                  width={barWidth}
                  height={Math.max(0, incomeHeight)}
                  rx="4"
                  className="finance-chart__bar finance-chart__bar--income"
                >
                  <title>{`${label}: receitas ${currency.format(income / 100)}`}</title>
                </rect>
                <rect
                  x={center + 2}
                  y={baseline - expenseHeight}
                  width={barWidth}
                  height={Math.max(0, expenseHeight)}
                  rx="4"
                  className="finance-chart__bar finance-chart__bar--expenses"
                >
                  <title>{`${label}: despesas ${currency.format(expenses / 100)}`}</title>
                </rect>
                <text x={center} y={chart.height - 13} textAnchor="middle" className="finance-chart__month-label">
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

export function CategoryChart({ categories = [] }) {
  const data = categories
    .map((category, index) => ({
      ...category,
      value: Math.max(0, Number(category.value ?? category.projectedCents) || 0),
      color: category.color || colors[index % colors.length],
    }))
    .filter(({ value }) => value > 0);
  const total = data.reduce((sum, category) => sum + category.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offsets = data.map((_, index) => data.slice(0, index)
    .reduce((sum, category) => sum + (category.value / total) * circumference, 0));

  if (!total) {
    return (
      <section className="finance-category-chart finance-category-chart--empty" aria-label="Despesas por categoria">
        <div className="finance-category-chart__ring finance-category-chart__ring--empty" aria-hidden="true" />
        <p>As despesas por categoria aparecem aqui.</p>
      </section>
    );
  }

  return (
    <section className="finance-category-chart" aria-label="Distribuição das despesas por categoria">
      <div className="finance-category-chart__visual">
        <svg
          className="finance-category-chart__svg"
          viewBox="0 0 144 144"
          role="img"
          aria-label={`Total de despesas: ${currency.format(total / 100)}`}
        >
          <title>Despesas por categoria</title>
          <desc>
            {data.map(({ name, value }) =>
              `${name}: ${currency.format(value / 100)}, ${Math.round((value / total) * 100)}%`
            ).join('. ')}
          </desc>
          <circle cx="72" cy="72" r={radius} className="finance-category-chart__track" />
          {data.map(({ name, value, color }, index) => {
            const segment = (value / total) * circumference;
            return (
              <circle
                key={`${name}-${index}`}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth="16"
                strokeDasharray={`${segment} ${circumference - segment}`}
                strokeDashoffset={-(offsets[index] || 0)}
                transform="rotate(-90 72 72)"
              >
                <title>{`${name}: ${currency.format(value / 100)}`}</title>
              </circle>
            );
          })}
          <text x="72" y="62" textAnchor="middle" className="finance-category-chart__total-label">Total</text>
          <text x="72" y="90" textAnchor="middle" className="finance-category-chart__total-value">
            {compactCurrency.format(total / 100)}
          </text>
        </svg>
      </div>
      <ul className="finance-category-chart__list">
        {data.map(({ name, value, color }, index) => (
          <li className="finance-category-chart__item" key={`${name}-${index}`}>
            <span className="finance-category-chart__name">
              <i style={{ backgroundColor: color }} aria-hidden="true" />
              <span>{name}</span>
            </span>
            <span className="finance-category-chart__amount">{currency.format(value / 100)}</span>
            <span className="finance-category-chart__percent">{Math.round((value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
