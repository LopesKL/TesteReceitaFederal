import { ArrowRightOutlined, CheckCircleOutlined, InfoCircleOutlined, SearchOutlined, ShopOutlined, TagsOutlined } from '@ant-design/icons';
import { Button, Card } from 'antd';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PublicFooter, PublicHeader } from '@components/Layout';
import { cashbackDisclaimer, cashbackDisclaimerShort } from '@helpers/cashbackDisclaimer';

const howSteps = [
  {
    number: '01',
    icon: <SearchOutlined />,
    title: 'Encontre a loja',
    description: 'Pesquise pelo nome ou navegue pela lista. Você também pode filtrar as lojas por categoria.',
  },
  {
    number: '02',
    icon: <TagsOutlined />,
    title: 'Compare as ofertas',
    description: 'Veja as plataformas com cashback para aquela loja. Compare percentuais, valores fixos e condições da oferta.',
  },
  {
    number: '03',
    icon: <CheckCircleOutlined />,
    title: 'Confira as regras',
    description: 'Abra a oferta na plataforma escolhida, confira as regras atualizadas e conclua a compra por lá.',
  },
];

const questions = [
  {
    question: 'O que é cashback?',
    answer: 'Cashback é uma parte do valor da compra que pode voltar para você, conforme as regras da plataforma que oferece o benefício.',
  },
  {
    question: 'O Cashback Radar paga o cashback?',
    answer: 'Não. O Cashback Radar é uma ferramenta de comparação e não oferece nem paga cashback. A plataforma onde a oferta é ativada define as condições, valida a compra e responde pelo pagamento do benefício.',
  },
  {
    question: 'Os percentuais exibidos são garantidos?',
    answer: 'Não. As taxas e condições podem mudar. Confira os detalhes na plataforma antes de comprar; ofertas antigas podem aparecer identificadas como desatualizadas.',
  },
  {
    question: 'O que significa “até” antes de uma taxa?',
    answer: '“Até” indica o percentual máximo anunciado. A taxa recebida pode ser menor e depender de produtos, categorias, cupons ou outras condições da oferta.',
  },
  {
    question: 'A estimativa mostra quanto vou receber?',
    answer: 'Ela é uma simulação com base no valor da compra e na taxa exibida. O valor final depende da confirmação da compra e das regras da plataforma.',
  },
  {
    question: 'Por que uma loja ou oferta não aparece?',
    answer: 'A lista depende das informações públicas encontradas nas fontes consultadas. Tente outra forma de escrever o nome da loja ou volte mais tarde para conferir novas ofertas.',
  },
];

function InfoPage({ page }) {
  const isFaq = page === 'faq';
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="cashback-app info-page">
      <PublicHeader page={page} />

      <main className="info-main">
        <section className="hero-shell info-intro">
          <div className="hero-copy info-intro-copy">
            <div className="eyebrow info-kicker">{isFaq ? 'Perguntas frequentes' : 'Seu guia para comparar melhor'}</div>
            <h1>{isFaq ? 'Dúvidas sobre cashback?' : 'Compare ofertas com mais clareza.'}</h1>
            <p className="hero-description">{isFaq
              ? 'Entenda como as ofertas aparecem, o que as taxas significam e onde confirmar as regras.'
              : 'Encontre uma loja, veja as opções disponíveis e confira as condições antes de comprar.'}</p>
          </div>
          <Card className="rates-sheet info-intro-note" bordered={false}>
            <div className="rates-sheet-heading">
              <div><span>{isFaq ? 'Cashback Radar' : 'Guia rápido'}</span><h2>{isFaq ? 'Antes de comprar' : 'Compare com clareza'}</h2></div>
              <span>{isFaq ? 'O que vale conferir' : 'Do início ao fim'}</span>
            </div>
            <div className="faq-hero-points">
              <p><CheckCircleOutlined /> Leia as regras da oferta.</p>
              <p><CheckCircleOutlined /> Confirme o valor na plataforma.</p>
            </div>
          </Card>
        </section>

        {isFaq ? (
          <section className="stores-section faq-content" aria-label="Perguntas frequentes">
            <div className="section-heading faq-section-heading">
              <div>
                <div className="eyebrow">FAQ</div>
                <h2>Respostas sobre o comparador</h2>
                <p>Informações sobre ofertas, estimativas e condições.</p>
              </div>
            </div>
            <div className="faq-list">
              {questions.map(({ question, answer }, index) => (
                <details className="faq-item" key={question} open={index === 0}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
            <aside className="faq-disclaimer" aria-label="Aviso sobre as ofertas de cashback">
              <InfoCircleOutlined aria-hidden="true" />
              <p><strong>Sobre as ofertas:</strong> {cashbackDisclaimer}</p>
            </aside>
          </section>
        ) : (
          <section className="how-info-content" aria-label="Etapas para comparar cashback">
            <div className="how-info-heading">
              <div>
                <span className="how-info-icon"><ShopOutlined /></span>
                <h2>Três passos para comparar</h2>
              </div>
              <p>Use as informações como ponto de partida e confirme os detalhes da oferta antes de finalizar a compra.</p>
            </div>
            <ol className="info-steps">
              {howSteps.map(({ number, icon, title, description }) => (
                <li className="info-step" key={number}>
                  <span className="info-step-number">{number}</span>
                  <span className="info-step-icon" aria-hidden="true">{icon}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
            <p className="info-data-note">{cashbackDisclaimer}</p>
          </section>
        )}

        <section className="closing-cta info-callout">
          <div>
            <div className="eyebrow">{isFaq ? 'Pronto para comparar?' : 'Cashback Radar'}</div>
            <h2>{isFaq ? 'Encontre sua próxima oferta.' : 'Comece pela loja que você procura.'}</h2>
            {isFaq && <p>Pesquise uma loja e compare as opções disponíveis.</p>}
          </div>
          <Button type="primary" onClick={() => navigate('/#stores')}>
            Explorar lojas <ArrowRightOutlined />
          </Button>
        </section>
      </main>

      <PublicFooter disclaimer={cashbackDisclaimerShort} />
    </div>
  );
}

export default InfoPage;
