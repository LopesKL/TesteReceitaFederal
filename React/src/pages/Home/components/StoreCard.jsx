import { ArrowRightOutlined } from '@ant-design/icons';
import { Button, Card } from 'antd';
import { platforms } from '@services/cashbackData';
import { homeStyles } from '@styles/home';
import { formatRate, getBestPlatform, getOfferDisplay, getStoreOfferCount, isOfferStale } from '../cashbackUtils';
import { PlatformMark, StoreMark } from './StoreMarks';

const livePlatformIds = platforms.map(({ id }) => id);

function StoreCard({ store, sourceData, sourceStatus, onCompare }) {
  const best = getBestPlatform(store, sourceData, sourceStatus);
  const bestRate = best ? store.rates[best.id] : null;
  const bestPartnerRecord = best && livePlatformIds.includes(best.id) ? store[`${best.id}Store`] : null;
  const bestIsMaximumRate = bestPartnerRecord?.rateQualifier === 'upTo';
  const amountOnlyPlatform = platforms.find((platform) => (
    store[`${platform.id}Store`]?.cashbackAmount > 0
    && !isOfferStale(store[`${platform.id}Store`], sourceData[platform.id], sourceStatus[platform.id])
  ));
  const lookupOnlyPlatform = platforms.find((platform) => (
    store[`${platform.id}Store`]?.rateStatus === 'app-only'
    && !isOfferStale(store[`${platform.id}Store`], sourceData[platform.id], sourceStatus[platform.id])
  ));
  const hasPartnerListing = livePlatformIds.some((platformId) => store[`${platformId}Store`]);
  const hasStalePartnerListing = platforms.some((platform) => (
    store[`${platform.id}Store`]
    && isOfferStale(store[`${platform.id}Store`], sourceData[platform.id], sourceStatus[platform.id])
  ));
  const availablePlatforms = getStoreOfferCount(store, sourceData, sourceStatus);

  return (
    <Card className="store-card" bordered>
      <StoreMark store={store} />
      <span className="store-category">{store.category}</span>
      <h3>{store.name}</h3>
      <div className="store-cashback-line">
        {best && bestRate > 0
          ? <>{bestIsMaximumRate && <span>Até</span>}<strong>{formatRate(bestRate)}%</strong><span>{bestPartnerRecord?.cashbackContext || 'de volta'}</span></>
          : amountOnlyPlatform
            ? <><strong>{getOfferDisplay(store[`${amountOnlyPlatform.id}Store`], store.rates[amountOnlyPlatform.id])}</strong><span>no {amountOnlyPlatform.name}</span></>
            : lookupOnlyPlatform
              ? <><strong>{getOfferDisplay(store[`${lookupOnlyPlatform.id}Store`], store.rates[lookupOnlyPlatform.id])}</strong><span>no {lookupOnlyPlatform.name}</span></>
              : !best && hasStalePartnerListing
                ? <span style={homeStyles.noCashbackRate}>Dados desatualizados</span>
                : !best && hasPartnerListing
                  ? <span style={homeStyles.noCashbackRate}>Sem taxa positiva</span>
                  : <span style={homeStyles.noCashbackRate}>Sem taxa encontrada</span>}
      </div>
      <div className="store-card-bottom">
        <span className="best-platform-mini">
          {best
            ? <><PlatformMark platform={best} small /> {best.name}</>
            : amountOnlyPlatform
              ? <><PlatformMark platform={amountOnlyPlatform} small /> {amountOnlyPlatform.name}</>
              : lookupOnlyPlatform
                ? <><PlatformMark platform={lookupOnlyPlatform} small /> {lookupOnlyPlatform.name}</>
                : hasStalePartnerListing ? 'Dados desatualizados' : 'Sem taxa disponível'}
        </span>
        <Button type="primary" aria-label={`Comparar cashback em ${store.name}`} onClick={() => onCompare(store)}>
          Comparar <ArrowRightOutlined />
        </Button>
      </div>
      <span style={homeStyles.storePlatformCount}>
        {availablePlatforms} {availablePlatforms === 1 ? 'plataforma comparada' : 'plataformas comparadas'}
      </span>
    </Card>
  );
}

export default StoreCard;
