import { ArrowRightOutlined, InfoCircleOutlined, LineChartOutlined, TagOutlined } from '@ant-design/icons';
import { Card, Empty } from 'antd';
import { platforms } from '@services/cashbackData';
import { trackCashbackClick } from '@services/analytics';
import { cashbackDisclaimerShort } from '@helpers/cashbackDisclaimer';
import { homeStyles } from '@styles/home';
import { formatDateTime, getOfferConditions, getOfferDisplay } from '../cashbackUtils';
import { PlatformMark } from './StoreMarks';

export function StoreComparisonSection({ selectedStore, offers, sourceStatus }) {
  return (
    <section id="comparison" className="comparison-section has-ad-after" style={homeStyles.sectionAnchor}>
      <div className="section-heading comparison-heading">
        <div>
          <div className="eyebrow">Comparador</div>
          <h2>{selectedStore ? `Taxas em ${selectedStore.name}` : 'Compare as taxas'}</h2>
          <p>{selectedStore
            ? <>Veja as plataformas com cashback disponível em <strong>{selectedStore.name}</strong>.</>
            : 'Busque uma loja para ver as plataformas com cashback disponível.'}</p>
        </div>
        <div className="heading-note"><span>Ofertas atuais das fontes consultadas</span></div>
      </div>

      {selectedStore ? offers.length > 0 ? (
        <div className="comparison-grid">
          {offers.map(({ platform, rate, record }) => {
            const partnerUrl = record?.leadUrl || record?.storeUrl;
            const conditions = getOfferConditions(record);
            const description = record?.rateStatus === 'app-only'
              ? `Oferta disponível no app do ${platform.name}.`
              : record?.conditional || record?.isConditional
                ? conditions || `Confira as condições da oferta no ${platform.name}.`
                : record?.rateQualifier === 'upTo'
                  ? 'Percentual máximo informado pela plataforma.'
                  : conditions || `Cashback disponível no ${platform.name}.`;

            return (
              <Card className="rate-card" key={platform.id} bordered>
                <div className="rate-card-top"><PlatformMark platform={platform} /></div>
                <h3>{platform.name}</h3>
                <div className="rate-value">{getOfferDisplay(record, rate) || 'Cashback disponível'}</div>
                <p className="rate-description">{description}</p>
                {partnerUrl ? (
                  <a
                    className="partner-store-link comparison-store-link"
                    href={partnerUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackCashbackClick({ store: selectedStore, platform, rate, record, placement: 'comparison_section' })}
                  >
                    {record?.leadUrl ? 'Ver oferta' : 'Ver loja'} no {platform.name} <ArrowRightOutlined />
                  </a>
                ) : (
                  <div className="rate-conditions"><TagOutlined /><span>Confirme as condições no site da plataforma.</span></div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <div style={homeStyles.emptyComparison}>
          {platforms.some(({ id }) => sourceStatus[id] === 'loading')
            ? `Consultando cashback para ${selectedStore.name}…`
            : `Nenhuma taxa de cashback atual foi encontrada para ${selectedStore.name}.`}
        </div>
      ) : (
        <div style={homeStyles.emptyComparison}>Selecione uma loja pela busca para comparar o cashback.</div>
      )}
      {selectedStore && offers.length > 0 && (
        <div className="comparison-footnote"><InfoCircleOutlined /> Exibindo somente plataformas com cashback encontrado. {cashbackDisclaimerShort}</div>
      )}
    </section>
  );
}

export function StoreHistorySection({ selectedStore, entries }) {
  return (
    <section id="history" className="history-section has-ad-after" style={homeStyles.sectionAnchor}>
      <div className="history-intro">
        <div className="eyebrow">Histórico</div>
        <h2>{selectedStore ? `Histórico em ${selectedStore.name}` : 'Histórico de cashback'}</h2>
        <p>{selectedStore
          ? `Observações de cashback registradas neste navegador para ${selectedStore.name}.`
          : 'Busque uma loja para ver o histórico de suas taxas.'}</p>
        <a href="#comparison">Ver taxas atuais <ArrowRightOutlined /></a>
      </div>
      <Card className="history-panel" title={<span className="history-card-title"><LineChartOutlined />
        {selectedStore ? `Histórico de taxas · ${selectedStore.name}` : 'Histórico de taxas'}
      </span>}>
        {entries.length > 0 ? (
          <div style={homeStyles.historyList} aria-label={`Histórico de cashback para ${selectedStore.name}`}>
            {entries.map((entry, index) => {
              const platform = platforms.find(({ id }) => id === entry.platformId);
              if (!platform) return null;
              return (
                <div className="history-row" key={`${entry.platformId}-${entry.recordedAt}-${index}`}>
                  <PlatformMark platform={platform} small />
                  <strong>{platform.name}</strong>
                  <span>{getOfferDisplay(entry, entry.rate) || 'Cashback disponível'}</span>
                  <time dateTime={entry.recordedAt}>{formatDateTime(entry.recordedAt)}</time>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="history-empty">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={null} />
            <p>{selectedStore
              ? 'Ainda não há observações para esta loja. O histórico começa com as próximas consultas às plataformas.'
              : 'Busque uma loja para consultar o histórico filtrado.'}</p>
          </div>
        )}
      </Card>
    </section>
  );
}
