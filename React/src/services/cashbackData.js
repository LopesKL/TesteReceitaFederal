export const platforms = [
  { id: 'meliuz', name: 'Méliuz', className: 'meliuz', mark: 'M', logoUrl: 'https://www.meliuz.com.br/favicon.ico' },
  { id: 'cuponomia', name: 'Cuponomia', className: 'cuponomia', mark: 'c', logoUrl: 'https://www.cuponomia.com.br/favicon.ico' },
  { id: 'mycashback', name: 'MyCashback', className: 'mycashback', mark: 'My', logoUrl: 'https://www.mycashback.com.br/favicon.ico' },
  { id: 'zoom', name: 'Zoom', className: 'zoom', mark: 'z', logoUrl: 'https://www.zoom.com.br/favicon.ico' },
  { id: 'buscape', name: 'Buscapé', className: 'buscape', mark: 'b', logoUrl: 'https://www.buscape.com.br/favicon.ico' },
  { id: 'picodi', name: 'Picodi', className: 'picodi', mark: 'P', logoUrl: 'https://www.picodi.com/favicon.ico' },
  { id: 'cashbe', name: 'Cashbe', className: 'cashbe', mark: 'C', logoUrl: 'https://cashbe.com.br/favicon.ico' },
  { id: 'ganhedevolta', name: 'Ganhe de Volta', className: 'ganhedevolta', mark: 'G', logoUrl: 'https://www.ganhedevolta.com.br/favicon.ico' },
  { id: 'beruby', name: 'Beruby', className: 'beruby', mark: 'b', logoUrl: 'https://br.beruby.com/favicon.ico' },
  { id: 'inter', name: 'Inter Shop', className: 'inter', mark: 'I', logoUrl: 'https://shopping.inter.co/favicon.ico' },
  { id: 'picpay', name: 'PicPay', className: 'picpay', mark: 'P', logoUrl: 'https://picpay.com/favicon.ico' },
  { id: 'recargapay', name: 'RecargaPay', className: 'recargapay', mark: 'R', logoUrl: 'https://recargapay.com.br/favicon.ico' },
  { id: 'nubank', name: 'Nubank', className: 'nubank', mark: 'Nu', logoUrl: 'https://nubank.com.br/favicon.ico' },
  { id: 'magalupay', name: 'MagaluPay', className: 'magalupay', mark: 'M', logoUrl: 'https://especiais.magazineluiza.com.br/favicon.ico' },
];

const storeAliases = new Map([
  ['magazineluiza', 'magalu'],
  ['magazineluizaoficial', 'magalu'],
  ['shopeebrasil', 'shopee'],
  ['amazoncombr', 'amazon'],
  ['amazonbrasil', 'amazon'],
  ['kabum', 'kabum'],
]);

export const normalizeStoreName = (name) => {
  const key = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return storeAliases.get(key) || key;
};

export function mergePartnerStores(sourceStoresByPlatform = {}) {
  const emptyRates = () => Object.fromEntries(platforms.map(({ id }) => [id, null]));
  const merged = [];
  const indexesByName = new Map();

  Object.entries(sourceStoresByPlatform).forEach(([platformId, partnerStores]) => {
    if (!platforms.some((platform) => platform.id === platformId)) return;
    (Array.isArray(partnerStores) ? partnerStores : []).forEach((partnerStore) => {
      const name = String(partnerStore?.name || '').trim();
      const key = normalizeStoreName(name);
      if (!key) return;
      let existingIndex = indexesByName.get(key);

      if (existingIndex === undefined) {
        const store = {
          id: `partner-${key}`,
          name,
          category: partnerStore.category || 'Loja parceira',
          categoryGroup: partnerStore.categoryGroup || 'Outras',
          monogram: name.slice(0, 3).toUpperCase(),
          logoUrl: null,
          tone: 'generic',
          rates: emptyRates(),
          ...Object.fromEntries(platforms.map(({ id }) => [`${id}Store`, null])),
        };
        existingIndex = merged.length;
        indexesByName.set(key, existingIndex);
        merged.push(store);
      }

      merged[existingIndex] = {
        ...merged[existingIndex],
        logoUrl: merged[existingIndex].logoUrl || (typeof partnerStore.logoUrl === 'string' && /^https:\/\//i.test(partnerStore.logoUrl)
          ? partnerStore.logoUrl
          : null),
        rates: { ...merged[existingIndex].rates, [platformId]: partnerStore.cashbackRate },
        [`${platformId}Store`]: partnerStore,
      };
    });
  });

  return merged;
}
