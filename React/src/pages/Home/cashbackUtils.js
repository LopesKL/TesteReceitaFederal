import { platforms } from '@services/cashbackData';

const STALE_AFTER_HOURS = 24;

export const getTopCashbackPlatforms = (store, limit = 5, sourceData = {}, sourceStatus = {}) => {
  if (!store?.rates) return [];
  return platforms
    .filter((platform) => (
      Number.isFinite(store.rates[platform.id])
      && store.rates[platform.id] > 0
      && !isOfferStale(store[`${platform.id}Store`], sourceData[platform.id], sourceStatus[platform.id])
    ))
    .sort((first, second) => store.rates[second.id] - store.rates[first.id])
    .slice(0, limit);
};

export const getBestPlatform = (store, sourceData, sourceStatus) => (
  getTopCashbackPlatforms(store, 1, sourceData, sourceStatus)[0] || null
);

export const formatRate = (rate) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(rate);

export const getOfferDisplay = (record, rate) => {
  if (record?.cashbackDisplay) return record.cashbackDisplay;
  if (Number.isFinite(record?.cashbackAmount) && record.cashbackAmount > 0) {
    const currency = /^[A-Z]{3}$/.test(record.cashbackCurrency || '') ? record.cashbackCurrency : 'BRL';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(record.cashbackAmount);
  }
  if (rate === 0) return 'Sem cashback';
  if (Number.isFinite(rate)) return `${record?.rateQualifier === 'upTo' ? 'Até ' : ''}${formatRate(rate)}%`;
  return null;
};

export const hasAvailableOffer = (record, rate) => (
  (Number.isFinite(rate) && rate > 0)
  || (Number.isFinite(record?.cashbackAmount) && record.cashbackAmount > 0)
  || (Boolean(record?.cashbackDisplay) && !/sem cashback/i.test(record.cashbackDisplay))
);

export const getStoreOfferCount = (store, sourceData = {}, sourceStatus = {}) => platforms.filter((platform) => (
  hasAvailableOffer(store?.[`${platform.id}Store`], store?.rates?.[platform.id])
  && !isOfferStale(store?.[`${platform.id}Store`], sourceData[platform.id], sourceStatus[platform.id])
)).length;

export const formatDateTime = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
};

export const isOfferStale = (record, data, status) => {
  if (!record) return false;
  if (data?.stale === true) return true;
  if (status === 'error') return true;
  const fetchedAt = data?.fetchedAt ? new Date(data.fetchedAt).getTime() : null;
  const validUntil = record?.validUntil ? new Date(record.validUntil).getTime() : null;
  return !Number.isFinite(fetchedAt)
    || Date.now() - fetchedAt > STALE_AFTER_HOURS * 60 * 60 * 1000
    || (Number.isFinite(validUntil) && validUntil < Date.now());
};

export const getPromotionLabel = (record) => {
  if (typeof record?.promotion === 'string') return record.promotion;
  return record?.promotion?.label || record?.promotionLabel || (record?.isPromotional ? 'Oferta promocional' : null);
};

export const getOfferConditions = (record) => {
  const conditions = record?.conditions || record?.cashbackConditions || record?.limitations || record?.terms;
  if (typeof conditions === 'string') return conditions;
  if (Array.isArray(conditions)) return conditions.filter((item) => typeof item === 'string').join(' · ') || null;
  return conditions?.description || conditions?.summary || null;
};

export const getOfferState = (record, data, status) => {
  if (isOfferStale(record, data, status)) return 'stale';
  if (record?.rateStatus === 'app-only') return 'app-only';
  if (record?.offerStatus === 'stale') return 'stale';
  if (record?.conditional || record?.isConditional || record?.offerStatus === 'conditional') return 'conditional';
  if (record?.verified === true || record?.offerStatus === 'confirmed') return 'confirmed';
  return 'announced';
};

export const getCashbackEstimate = (record, rate, purchaseAmount) => {
  if (!Number.isFinite(purchaseAmount) || purchaseAmount <= 0) return null;
  if (Number.isFinite(record?.cashbackAmount) && record.cashbackAmount > 0) return record.cashbackAmount;
  return Number.isFinite(rate) && rate > 0 ? purchaseAmount * rate / 100 : null;
};
