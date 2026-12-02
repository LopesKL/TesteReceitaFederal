import { useMemo } from 'react';
import { ArrowRightOutlined, ClockCircleOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { Alert, Button, InputNumber, Modal, Tag } from 'antd';
import { platforms } from '@services/cashbackData';
import { trackCashbackClick } from '@services/analytics';
import { cashbackDisclaimer } from '@helpers/cashbackDisclaimer';
import { homeStyles } from '@styles/home';
import {
  formatDateTime,
  getCashbackEstimate,
  getOfferConditions,
  getOfferDisplay,
  getOfferState,
  getPromotionLabel,
  hasAvailableOffer,
  isOfferStale,
} from '../cashbackUtils';
import { PlatformMark, StoreMark } from './StoreMarks';

function StoreComparisonModal({ open, store, sourceData, sourceStatus, purchaseAmount, onClose }) {
  const comparisonOffers = useMemo(() => (store
    ? platforms
      .map((platform) => ({
        platform,
        rate: store.rates[platform.id],
        record: store[`${platform.id}Store`],
        data: sourceData[platform.id],
        status: sourceStatus[platform.id],
      }))
      .filter(({ record, rate }) => hasAvailableOffer(record, rate))
      .sort((first, second) => {
        const firstIsStale = isOfferStale(first.record, first.data, first.status);
        const secondIsStale = isOfferStale(second.record, second.data, second.status);
        if (firstIsStale !== secondIsStale) return firstIsStale ? 1 : -1;
        const firstHasRate = Number.isFinite(first.rate) && first.rate > 0;
        const secondHasRate = Number.isFinite(second.rate) && second.rate > 0;
        if (firstHasRate !== secondHasRate) return firstHasRate ? -1 : 1;
        if (firstHasRate) return second.rate - first.rate || first.platform.name.localeCompare(second.platform.name, 'pt-BR');
        return (second.record?.cashbackAmount || 0) - (first.record?.cashbackAmount || 0)
          || first.platform.name.localeCompare(second.platform.name, 'pt-BR');
      })
    : []), [sourceData, sourceStatus, store]);
  const currentComparisonOffers = comparisonOffers.filter(({ record, data, status }) => !isOfferStale(record, data, status));
  const staleOffersCount = comparisonOffers.length - currentComparisonOffers.length;
  const rateOffers = currentComparisonOffers.filter(({ rate }) => Number.isFinite(rate) && rate > 0);
  const fixedAmountOffers = currentComparisonOffers.filter(({ rate, record }) => (
    !(Number.isFinite(rate) && rate > 0) && Number.isFinite(record?.cashbackAmount) && record.cashbackAmount > 0
  ));
  const bestOfferGroup = rateOffers.length
    ? rateOffers.filter(({ rate }) => rate === rateOffers[0].rate)
    : fixedAmountOffers.length
      ? fixedAmountOffers.filter(({ record }) => record.cashbackAmount === fixedAmountOffers[0].record.cashbackAmount)
      : [];
  const bestOffer = bestOfferGroup[0] || null;
  const freshestStoreUpdate = platforms
    .map(({ id }) => sourceData[id]?.fetchedAt)
    .filter((value) => Boolean(formatDateTime(value)))
    .sort((first, second) => new Date(second).getTime() - new Date(first).getTime())[0];
  const failedSourcesCount = platforms.filter(({ id }) => sourceStatus[id] === 'error').length;
  const anySourceLoading = platforms.some(({ id }) => sourceStatus[id] === 'loading');

  return (
    <Modal
      className="cashback-store-modal"
      open={open && Boolean(store)}
      onCancel={onClose}
      title="Comparação de cashback"
      footer={null}
      width={960}
      centered
      destroyOnHidden
    >
      {store && (
        <div style={homeStyles.comparisonModalContent}>
          <div className="comparison-modal-header">
            <div className="comparison-modal-store">
              <StoreMark store={store} />
              <div>
                <span className="store-category">{store.category}</span>
                <h2>{store.name}</h2>
                <span style={homeStyles.modalUpdateTime}>
                  <ClockCircleOutlined />
                  {freshestStoreUpdate ? `Última coleta: ${formatDateTime(freshestStoreUpdate)}` : 'Horário da coleta não informado'}
                </span>
              </div>
            </div>
            <div className="modal-best-summary">
              <span>{bestOffer
                ? (rateOffers.length ? 'Melhor cashback encontrado' : 'Maior valor fixo encontrado')
                : staleOffersCount > 0 && currentComparisonOffers.length === 0
                  ? 'Nenhuma taxa atualizada'
                  : currentComparisonOffers.length > 0
                    ? 'Percentual não informado'
                    : 'Nenhuma taxa comparável'}</span>
              {bestOffer ? (
                <>
                  <strong>{getOfferDisplay(bestOffer.record, bestOffer.rate) || '—'}</strong>
                  <small><PlatformMark platform={bestOffer.platform} small /> {bestOffer.platform.name}</small>
                  {bestOfferGroup.length > 1 && <Tag className="modal-tie-tag">Empate na melhor oferta</Tag>}
                </>
              ) : (
                <small>{staleOffersCount > 0 && currentComparisonOffers.length === 0
                  ? 'As ofertas antigas aparecem abaixo com o aviso de desatualização.'
                  : currentComparisonOffers.length > 0
                    ? 'Consulte as condições e a taxa diretamente no aplicativo da plataforma.'
                    : 'Confira novamente quando as fontes retornarem ofertas.'}</small>
              )}
            </div>
          </div>

          <div className="ranking-heading">
            <div><h3>Ofertas por plataforma</h3><span>{currentComparisonOffers.length} atuais{staleOffersCount > 0 ? ` · ${staleOffersCount} desatualizadas` : ''}</span></div>
            <span>Maior taxa primeiro; dados antigos no fim</span>
          </div>

          {comparisonOffers.length > 0 ? (
            <>
              {staleOffersCount > 0 && currentComparisonOffers.length === 0 && (
                <Alert style={homeStyles.comparisonEmptyAlert} type="warning" showIcon message="Não há taxas atuais" description="As informações abaixo são da última coleta e não devem ser tratadas como ofertas vigentes." />
              )}
              <div className="cashback-offer-list" aria-label={`Ofertas de cashback para ${store.name}`}>
                {comparisonOffers.map(({ platform, rate, record, data, status }, index) => {
                  const isBest = bestOfferGroup.some((offer) => offer.platform.id === platform.id);
                  const offerState = getOfferState(record, data, status);
                  const promotionLabel = getPromotionLabel(record);
                  const conditions = getOfferConditions(record);
                  const partnerUrl = record?.leadUrl || record?.storeUrl;
                  const estimate = getCashbackEstimate(record, rate, purchaseAmount);
                  const statusLabels = {
                    announced: 'Taxa anunciada',
                    confirmed: 'Taxa confirmada pela fonte',
                    conditional: 'Oferta condicional',
                    stale: 'Dado desatualizado',
                    'app-only': 'Taxa exibida no app',
                  };

                  return (
                    <article className={`cashback-offer-row${isBest ? ' is-best' : ''}${offerState === 'stale' ? ' is-stale' : ''}`} key={platform.id}>
                      <span className="offer-rank" aria-label={`Posição ${index + 1}`}>{index + 1}</span>
                      <PlatformMark platform={platform} />
                      <div className="offer-platform-details">
                        <strong>{platform.name}</strong>
                        <span className={`offer-data-state is-${offerState}`}>
                          {offerState === 'stale' && <InfoCircleOutlined />}
                          {offerState === 'conditional' && <InfoCircleOutlined />}
                          {statusLabels[offerState]}
                          {data?.fetchedAt && <small> · {formatDateTime(data.fetchedAt)}</small>}
                        </span>
                        {(promotionLabel || conditions || record?.rateQualifier === 'upTo') && (
                          <div className="offer-extra-tags">
                            {promotionLabel && <Tag color="gold">{promotionLabel}</Tag>}
                            {record?.rateQualifier === 'upTo' && <Tag>Percentual máximo</Tag>}
                          </div>
                        )}
                        <p style={homeStyles.offerConditions}>
                          {conditions || (offerState === 'stale'
                            ? 'A coleta está indisponível ou tem mais de 24 horas. Confirme a taxa na plataforma antes de comprar.'
                            : offerState === 'conditional'
                              ? 'A taxa depende das condições indicadas pela plataforma.'
                              : data?.partial
                                ? 'A lista consultada é parcial; confirme a oferta e as condições na plataforma.'
                                : 'A elegibilidade e as regras podem variar por produto; confira os detalhes na plataforma.')}
                        </p>
                        {record?.cashbackAlternatives?.length > 0 && (
                          <small>
                            Outras ofertas identificadas: {record.cashbackAlternatives
                              .map((offer) => getOfferDisplay(offer, offer.cashbackRate))
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        )}
                      </div>
                      <div className="offer-value-column">
                        <strong className="offer-rate-value">{getOfferDisplay(record, rate) || '—'}</strong>
                        {isBest && <Tag className="offer-best-tag">{bestOfferGroup.length > 1 ? 'Melhor · empate' : 'Melhor oferta'}</Tag>}
                        {estimate != null && (
                          <span className="offer-estimate">
                            {record?.rateQualifier === 'upTo' ? 'Até ' : ''}
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(estimate)}
                            <small>estimados</small>
                          </span>
                        )}
                        {partnerUrl && (
                          <Button
                            className="offer-open-button"
                            type={isBest ? 'primary' : 'default'}
                            size="small"
                            href={partnerUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => trackCashbackClick({ store, platform, rate, record, placement: 'comparison_modal' })}
                          >
                            Ver oferta <ArrowRightOutlined />
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          ) : (
            <Alert
              style={homeStyles.comparisonEmptyAlert}
              type={anySourceLoading ? 'info' : 'warning'}
              showIcon
              message={anySourceLoading ? 'Consultando as plataformas' : 'Nenhuma oferta disponível para esta loja'}
              description={failedSourcesCount === platforms.length
                ? 'As fontes estão indisponíveis. Tente atualizar a lista de uma plataforma e consulte novamente.'
                : 'As plataformas consultadas não retornaram uma taxa de cashback para esta loja.'}
            />
          )}

          <p className="modal-data-footnote"><InfoCircleOutlined /> {cashbackDisclaimer} Ofertas marcadas como “até” representam o máximo anunciado.</p>
        </div>
      )}
    </Modal>
  );
}

export default StoreComparisonModal;
