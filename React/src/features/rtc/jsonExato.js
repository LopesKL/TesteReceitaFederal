// Não converte números fiscais para Number: mantém todos os dígitos e a escala.
export class NumeroJson {
  constructor(texto) { this.texto = texto; }
}

export function lerJsonExato(texto) {
  const marca = `__rtc_${Math.random().toString(36).slice(2)}_`;
  let convertido = '';
  let emTexto = false;
  let escape = false;
  for (let i = 0; i < texto.length;) {
    const c = texto[i];
    if (emTexto) {
      convertido += c;
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') emTexto = false;
      i++;
    } else if (c === '"') {
      emTexto = true; convertido += c; i++;
    } else if (c === '-' || /[0-9]/.test(c)) {
      const numero = texto.slice(i).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (!numero) { convertido += c; i++; continue; }
      convertido += JSON.stringify(marca + numero[0]);
      i += numero[0].length;
    } else { convertido += c; i++; }
  }
  return JSON.parse(convertido, (_, valor) => typeof valor === 'string' && valor.startsWith(marca) ? new NumeroJson(valor.slice(marca.length)) : valor);
}

export function escreverJsonExato(valor, nivel = 0) {
  if (valor instanceof NumeroJson) return valor.texto;
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor);
  const espaco = '  '.repeat(nivel);
  const proximo = '  '.repeat(nivel + 1);
  const linhas = Array.isArray(valor)
    ? valor.map(item => `${proximo}${escreverJsonExato(item, nivel + 1)}`)
    : Object.entries(valor).map(([chave, item]) => `${proximo}${JSON.stringify(chave)}: ${escreverJsonExato(item, nivel + 1)}`);
  if (!linhas.length) return Array.isArray(valor) ? '[]' : '{}';
  return `${Array.isArray(valor) ? '[' : '{'}\n${linhas.join(',\n')}\n${espaco}${Array.isArray(valor) ? ']' : '}'}`;
}

export function textoValor(valor) {
  if (valor instanceof NumeroJson) return valor.texto;
  if (valor === null || valor === undefined) return '';
  return typeof valor === 'object' ? escreverJsonExato(valor) : String(valor);
}
