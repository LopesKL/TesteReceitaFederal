import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';
import {
  ArrowDownOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  BankOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  CreditCardOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  RiseOutlined,
  SwapOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import {
  Button,
  Checkbox,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Radio,
  Spin,
  Select,
  Tag,
  message,
} from 'antd';
import { useLocation, useNavigate } from 'react-router';
import { CashflowChart, CategoryChart } from './FinanceCharts';
import {
  computeMonthSummary,
  forecast,
  formatBRL,
  loadPendingFinanceStates,
  makeId,
} from './model';
import { createFinanceSeed } from './seed';
import { getFirebaseServices, isFirebaseConfigured } from './firebase';
import { mergeFinanceChanges, persistFinanceState, subscribeFinanceState, subscribeToFirebaseUser } from './firebaseStore';
import './finance.css';

dayjs.locale('pt-br');

const sectionCopy = {
  '/': ['Visão geral', 'O que entra, o que sai e quanto fica livre neste mês.'],
  '/receitas': ['Receitas', 'Acompanhe o que você espera receber e o que já entrou.'],
  '/despesas': ['Despesas', 'Contas diretas, compras no cartão e vencimentos em um só lugar.'],
  '/parcelamentos': ['Parcelamentos', 'Veja o compromisso de cada compra e quando ele termina.'],
  '/planejamento': ['Planejamento', 'Uma leitura dos próximos 12 meses para decidir com calma.'],
  '/investimentos': ['Investimentos', 'Acompanhe aplicações, resgates e evolução do patrimônio.'],
  '/contas': ['Contas e cartões', 'Saldos e faturas separados para evitar contagem em dobro.'],
  '/relatorios': ['Relatórios', 'Compare sua renda, seus gastos e a evolução do patrimônio.'],
  '/configuracoes': ['Configurações', 'Ajuste categorias, orçamentos e dados de demonstração.'],
};

const shortMonth = (date) => dayjs(date).format('MMM').replace('.', '');
const monthKey = (date) => dayjs(date).format('YYYY-MM');
const parseMonth = (value) => dayjs(`${value}-01`);
const defaultDateForMonth = (value) => value === monthKey(dayjs()) ? dayjs() : parseMonth(value);
const dateLabel = (value) => value ? dayjs(value).format('DD MMM') : '—';
const syncFailureCopy = (error) => error?.pendingRecoveryUnavailable
  ? 'A sincronização falhou e o navegador não conseguiu guardar uma cópia de recuperação. Mantenha esta página aberta e tente novamente.'
  : 'Não foi possível sincronizar. Seus dados continuam nesta tela e na fila local de recuperação; tente sincronizar novamente.';
const amount = (cents) => formatBRL(Number(cents) || 0);
const centsFromInput = (value) => Math.round((Number(value) || 0) * 100);
const valueFromCents = (value) => (Number(value) || 0) / 100;
const investmentBalance = (item) => item.currentBalanceCents ?? item.balanceCents ?? 0;
const investmentContributed = (item) => item.contributedCents ?? item.investedCents ?? 0;
const netInvestmentContributed = (state, investment) => {
  const movements = (state.investmentMovements || []).filter((item) => item.investmentId === investment.id);
  if (!movements.length) return investmentContributed(investment);
  return movements.reduce((total, item) => total + (item.type === 'contribution' ? item.amountCents : -item.amountCents), 0);
};
const installmentCount = (item) => Math.max(1, Number(item.totalInstallments || item.count) || 1);
const installmentBasePaidCount = (item) => Math.max(0, Number(item.paidInstallments || 0));
const installmentValueCents = (item, index) => {
  const total = Math.max(0, Number(item.totalCents) || 0);
  const count = installmentCount(item);
  const quotient = Math.floor(total / count);
  return quotient + (index <= total % count ? 1 : 0);
};
const installmentCompletedCount = (item) => {
  const basePaid = installmentBasePaidCount(item);
  const completedFromHistory = Object.entries(item.payments || {}).filter(([index, payment]) => {
    const installmentIndex = Number(index);
    const due = payment.actualCents ?? installmentValueCents(item, installmentIndex);
    return installmentIndex > basePaid && (payment.paidCents || 0) >= due;
  }).length;
  return Math.min(installmentCount(item), basePaid + completedFromHistory);
};
const installmentRemainingCents = (item) => {
  const basePaid = installmentBasePaidCount(item);
  return Array.from({ length: Math.max(0, installmentCount(item) - basePaid) }, (_, offset) => basePaid + offset + 1)
    .reduce((sum, index) => {
      const payment = item.payments?.[index] || {};
      const due = payment.actualCents ?? installmentValueCents(item, index);
      return sum + Math.max(0, due - (payment.paidCents || 0));
    }, 0);
};
const cardUsedCents = (state, cardId) => {
  const purchaseBalances = (state.expenses || []).filter((item) => item.cardId === cardId && !item.installmentId && item.status !== 'cancelled').reduce((sum, item) => sum + (item.actualCents ?? item.expectedCents ?? 0), 0);
  const cardInstallments = (state.installments || []).filter((item) => item.cardId === cardId && item.status !== 'cancelled');
  const installmentBalances = cardInstallments.reduce((sum, item) => sum + installmentRemainingCents(item), 0);
  const recordedInstallmentPayments = cardInstallments.reduce((sum, item) => (
    sum + Object.values(item.payments || {}).reduce((total, payment) => total + Math.max(0, Number(payment.paidCents) || 0), 0)
  ), 0);
  const paidInvoices = (state.invoices || []).filter((item) => item.cardId === cardId).reduce((sum, item) => sum + (item.paidCents || 0), 0);
  const invoiceAdjustments = (state.invoices || []).filter((item) => item.cardId === cardId).reduce((sum, invoice) => {
    const reconciled = computeMonthSummary(state, monthKey(invoice.dueDate)).invoices.find((item) => item.id === invoice.id);
    return sum + (reconciled?.adjustmentCents || 0);
  }, 0);
  return Math.max(0, purchaseBalances + installmentBalances + invoiceAdjustments - paidInvoices + recordedInstallmentPayments);
};
const titleCase = (value = '') => value.charAt(0).toUpperCase() + value.slice(1);
const hasSettledOccurrence = (item, type) => type === 'income'
  ? item.status === 'received' || (item.receivedCents || 0) > 0
  : item.status === 'paid' || (item.paidCents || 0) > 0;
const cardInvoiceDueDate = (card, purchaseDate) => {
  const closingCycle = purchaseDate.date() > Number(card.closingDay || 31) ? purchaseDate.add(1, 'month') : purchaseDate;
  const dueMonth = closingCycle.add(1, 'month');
  const dueDay = Math.min(Number(card.dueDay || 1), dueMonth.daysInMonth());
  return dueMonth.date(dueDay).format('YYYY-MM-DD');
};

const statusLabels = {
  planned: 'Previsto',
  pending: 'Pendente',
  partial: 'Parcial',
  paid: 'Pago',
  received: 'Recebido',
  overdue: 'Atrasado',
  cancelled: 'Cancelado',
};

function StatusPill({ status }) {
  const classes = {
    paid: 'is-positive',
    received: 'is-positive',
    partial: 'is-warning',
    overdue: 'is-negative',
    cancelled: 'is-muted',
  };
  return <span className={`finance-status ${classes[status] || ''}`}><i />{statusLabels[status] || 'Previsto'}</span>;
}

function Metric({ label, value, hint, tone = 'default', icon }) {
  return (
    <article className={`finance-metric finance-metric--${tone}`}>
      <div className="finance-metric__top"><span>{label}</span>{icon && <span className="finance-metric__icon">{icon}</span>}</div>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </article>
  );
}

function SectionHeading({ title, detail, action }) {
  return (
    <div className="finance-section-heading">
      <div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>
      {action}
    </div>
  );
}

function EmptyRows({ children = 'Nada por aqui neste período.' }) {
  return <div className="finance-empty"><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={children} /></div>;
}

function FinanceApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const route = sectionCopy[location.pathname] ? location.pathname : '/';
  const [financeState, setFinanceState] = useState(null);
  const [firebaseUid, setFirebaseUid] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState(() => isFirebaseConfigured() ? 'connecting' : 'unconfigured');
  const [connectionError, setConnectionError] = useState(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [syncStatus, setSyncStatus] = useState('saved');
  const syncRevision = useRef(0);
  const financeStateRef = useRef(null);
  const [month, setMonth] = useState(() => monthKey(dayjs()));
  const [dialog, setDialog] = useState(null);
  const [form] = Form.useForm();
  const [messageApi, contextHolder] = message.useMessage();
  const state = financeState || createFinanceSeed();
  const summary = useMemo(() => computeMonthSummary(state, month), [state, month]);
  const yearForecast = useMemo(() => forecast(state, month, 12), [state, month]);
  const sixMonthForecast = useMemo(() => forecast(state, parseMonth(month).subtract(5, 'month').format('YYYY-MM'), 6), [state, month]);
  const categories = state.categories || [];
  const accounts = state.accounts || [];
  const cards = state.cards || [];
  const installments = state.installments || [];
  const investments = state.investments || [];
  const invoices = summary.invoices || [];
  const dialogType = dialog?.kind === 'edit-entry' ? dialog.payload?._type : dialog?.kind;
  const isIncomeDialog = dialogType === 'income';
  const isExpenseDialog = dialogType === 'expense';
  const isTransactionDialog = isIncomeDialog || isExpenseDialog;
  const incomeCategories = categories.filter((item) => item.kind !== 'expense' && !item.archived && !item.system);
  const expenseCategories = categories.filter((item) => item.kind !== 'income' && !item.archived && !item.system);
  const categoryOptions = (dialogType === 'income' ? incomeCategories : expenseCategories).map((item) => ({ value: item.id, label: item.name }));
  const monthLabel = titleCase(parseMonth(month).format('MMMM [de] YYYY'));
  const [pageTitle, pageDescription] = sectionCopy[route];

  useEffect(() => {
    if (!isFirebaseConfigured()) return undefined;
    let stopFinanceSubscription = () => {};
    let activeUid = null;

    getFirebaseServices();
    const stopAuthSubscription = subscribeToFirebaseUser((user) => {
      if (activeUid === user.uid) return;
      activeUid = user.uid;
      stopFinanceSubscription();
      setFirebaseUid(user.uid);
      setFinanceState(null);
      setConnectionStatus('loading');
      setSyncStatus('saved');
      let initialStateHandled = false;
      stopFinanceSubscription = subscribeFinanceState(user.uid, (nextState) => {
        if (!initialStateHandled) {
          initialStateHandled = true;
          const pending = loadPendingFinanceStates(user.uid);
          if (pending.length) {
            const recoveredState = pending.reduce(
              (state, entry) => mergeFinanceChanges(entry.baseState, entry.nextState, state),
              nextState,
            );
            financeStateRef.current = recoveredState;
            setFinanceState(recoveredState);
            setConnectionStatus('ready');
            setSyncStatus('saving');
            const revision = ++syncRevision.current;
            persistFinanceState(user.uid, recoveredState, nextState).then((syncedState) => {
              if (syncRevision.current !== revision) return;
              financeStateRef.current = syncedState;
              setFinanceState(syncedState);
              setSyncStatus('saved');
            }).catch((error) => {
              if (syncRevision.current === revision) setSyncStatus('error');
              console.error('Falha ao recuperar alterações financeiras pendentes:', error);
              messageApi.error(syncFailureCopy(error));
            });
            return;
          }
        }
        financeStateRef.current = nextState;
        setFinanceState(nextState);
        setConnectionStatus('ready');
      }, (error) => {
        setConnectionError(error);
        setConnectionStatus('error');
      }, () => {
        messageApi.warning('Encontramos dados locais antigos e os preservamos como backup neste navegador. A tela mostra os dados carregados do Firestore.');
      });
    }, (error) => {
      setConnectionError(error);
      setConnectionStatus('error');
    });

    return () => {
      stopAuthSubscription();
      stopFinanceSubscription();
    };
  }, [connectionAttempt, messageApi]);

  const updateState = (updater) => {
    const baseState = financeStateRef.current || state;
    const next = typeof updater === 'function' ? updater(baseState) : updater;
    financeStateRef.current = next;
    setFinanceState(next);
    if (!firebaseUid) {
      messageApi.error('A conexão com o Firestore ainda não está pronta.');
      return Promise.resolve(false);
    }

    const revision = ++syncRevision.current;
    setSyncStatus('saving');
    return persistFinanceState(firebaseUid, next, baseState).then((syncedState) => {
      if (syncRevision.current === revision) {
        financeStateRef.current = syncedState;
        setFinanceState(syncedState);
        setSyncStatus('saved');
      }
      return true;
    }).catch((error) => {
      if (syncRevision.current === revision) setSyncStatus('error');
      console.error('Falha ao sincronizar os dados financeiros:', error);
      messageApi.error(syncFailureCopy(error));
      return false;
    });
  };

  const retrySync = () => {
    if (!firebaseUid || !financeState) return;
    const revision = ++syncRevision.current;
    setSyncStatus('saving');
    persistFinanceState(firebaseUid, financeState).then((syncedState) => {
      if (syncRevision.current === revision) {
        financeStateRef.current = syncedState;
        setFinanceState(syncedState);
        setSyncStatus('saved');
      }
    }).catch((error) => {
      if (syncRevision.current === revision) setSyncStatus('error');
      console.error('Falha ao sincronizar os dados financeiros:', error);
      messageApi.error(`${syncFailureCopy(error)} Confira também sua conexão e as regras do Firestore.`);
    });
  };

  const retryConnection = () => {
    setConnectionError(null);
    setConnectionStatus('connecting');
    setConnectionAttempt((attempt) => attempt + 1);
  };

  if (!isFirebaseConfigured()) {
    return (
      <main className="finance-app">
        {contextHolder}
        <section className="finance-connection-card">
          <span className="finance-connection-card__eyebrow">Configuração necessária</span>
          <h1>Conecte o Fôlego ao Firebase</h1>
          <p>Para guardar seus dados no Firestore, adicione a configuração do app Web Firebase ao arquivo <code>.env</code>.</p>
          <ol>
            <li>No Firebase Console, crie um projeto e cadastre um app Web.</li>
            <li>Em Authentication, habilite o provedor <strong>Anônimo</strong>.</li>
            <li>Crie o banco Cloud Firestore e publique as regras deste projeto.</li>
            <li>Copie <code>.env.example</code> para <code>.env</code> e preencha as variáveis Firebase.</li>
            <li>Reinicie o servidor Vite para carregar as variáveis.</li>
          </ol>
          <p className="finance-connection-card__note">Cada navegador recebe um identificador anônimo persistente. Para acessar os mesmos dados em outro dispositivo, será necessário adicionar login e vincular a conta.</p>
        </section>
      </main>
    );
  }

  if (connectionStatus !== 'ready' || !financeState) {
    const hasError = connectionStatus === 'error';
    const errorCode = connectionError?.code;
    return (
      <main className="finance-app">
        {contextHolder}
        <section className={`finance-connection-card ${hasError ? 'is-error' : ''}`} aria-live="polite">
          {hasError ? (
            <>
              <span className="finance-connection-card__eyebrow">Não foi possível conectar</span>
              <h1>Confira o Firebase</h1>
              <p>{errorCode ? `Código: ${errorCode}.` : 'A conexão com o Firebase falhou.'} Verifique se o Firestore está criado, o login anônimo está habilitado e as regras foram publicadas.</p>
              <Button type="primary" onClick={retryConnection}>Tentar novamente</Button>
            </>
          ) : (
            <div className="finance-connection-loading"><Spin size="large" /><div><h1>Conectando seus dados</h1><p>Autenticando e carregando o Firestore…</p></div></div>
          )}
        </section>
      </main>
    );
  }

  const openDialog = (kind, payload = null) => {
    setDialog({ kind, payload });
    form.resetFields();
    if (kind === 'income' || kind === 'expense') {
      form.setFieldsValue({ date: defaultDateForMonth(month), paymentMode: 'direct', kind: 'one-time', amount: undefined });
    }
    if (kind === 'investment') form.setFieldsValue({ date: dayjs(), type: 'CDB', accountId: accounts[0]?.id });
    if (kind === 'movement') form.setFieldsValue({ date: dayjs(), movementType: payload?.movementType || 'contribution', accountId: payload?.investment?.accountId || accounts[0]?.id });
    if (kind === 'update-investment') form.setFieldsValue({ date: dayjs(), amount: valueFromCents(investmentBalance(payload)) });
    if (kind === 'installment') form.setFieldsValue({ date: dayjs(), count: 12, paidCount: 0, accountId: accounts[0]?.id });
    if (kind === 'account') form.setFieldsValue({ type: 'Conta corrente', initialBalance: 0, date: dayjs() });
    if (kind === 'card') form.setFieldsValue({ closingDay: 25, dueDay: 5, limit: undefined });
    if (kind === 'category') form.setFieldsValue({ color: '#397767', budget: undefined });
    if (kind === 'edit-category') form.setFieldsValue({ name: payload.name, color: payload.color || '#397767', budget: payload.budgetCents === null ? undefined : valueFromCents(payload.budgetCents) });
    if (kind === 'transfer') form.setFieldsValue({ date: dayjs(), accountFromId: accounts[0]?.id, accountToId: accounts[1]?.id });
    if (kind === 'edit-entry') {
      const entry = payload;
      const isIncome = entry._type === 'income';
      form.setFieldsValue({
        description: entry.description,
        amount: valueFromCents(entry.expectedCents),
        date: dayjs(entry.purchaseDate || entry.dueDate || entry.expectedDate),
        categoryId: entry.categoryId,
        paymentMode: entry.paymentMethod || 'direct',
        cardId: entry.cardId,
        accountId: entry.accountId,
        kind: entry.kind || 'one-time',
        recurrence: entry.recurrence?.frequency === 'monthly' ? 'monthly' : 'none',
        forecastMethod: entry.forecastMethod || 'manual',
        isIncome,
        editScope: 'one',
      });
    }
    if (kind === 'settle') {
      const entry = payload;
      form.setFieldsValue({
        date: dayjs(),
        accountId: entry.accountId || accounts[0]?.id,
        amount: valueFromCents(entry._type === 'income'
          ? Math.max(0, (entry.expectedCents || 0) - (entry.receivedCents || 0))
          : Math.max(0, (entry.actualCents ?? entry.expectedCents ?? 0) - (entry.paidCents || 0))),
        actualTotal: valueFromCents(entry.actualCents ?? entry.expectedCents ?? 0),
      });
    }
    if (kind === 'invoice') {
      form.setFieldsValue({ date: dayjs(), actualTotal: valueFromCents(payload.actualCents ?? payload.projectedCents), paidNow: 0, accountId: accounts[0]?.id });
    }
  };

  const closeDialog = () => { setDialog(null); form.resetFields(); };

  const handleSubmit = (values) => {
    if (dialog?.kind === 'income') {
      const entry = {
        id: makeId('inc'), description: values.description.trim(), categoryId: values.categoryId,
        expectedCents: centsFromInput(values.amount), receivedCents: 0,
        dueDate: values.date.format('YYYY-MM-DD'), expectedDate: values.date.format('YYYY-MM-DD'),
        status: 'planned', accountId: values.accountId || accounts[0]?.id || null,
        recurrence: values.recurrence === 'monthly' ? { frequency: 'monthly' } : null,
      };
      updateState((current) => ({ ...current, incomes: [...current.incomes, entry] }));
      messageApi.success('Receita adicionada');
    }

    if (dialog?.kind === 'expense') {
      const purchaseDate = values.date;
      const selectedCard = cards.find((card) => card.id === values.cardId);
      const entry = {
        id: makeId('exp'), description: values.description.trim(), categoryId: values.categoryId,
        kind: values.kind || 'one-time', expectedCents: centsFromInput(values.amount), actualCents: null,
        paidCents: 0, dueDate: values.paymentMode === 'card' && selectedCard ? cardInvoiceDueDate(selectedCard, purchaseDate) : purchaseDate.format('YYYY-MM-DD'),
        purchaseDate: purchaseDate.format('YYYY-MM-DD'),
        paymentMethod: values.paymentMode || 'direct', cardId: values.paymentMode === 'card' ? values.cardId : null,
        accountId: values.paymentMode === 'direct' ? (values.accountId || accounts[0]?.id || null) : null,
        status: 'pending', recurrence: values.paymentMode !== 'card' && ['fixed', 'variable'].includes(values.kind) ? { frequency: 'monthly' } : null,
        forecastMethod: values.forecastMethod || 'manual',
      };
      updateState((current) => ({ ...current, expenses: [...current.expenses, entry] }));
      messageApi.success('Despesa adicionada');
    }

    if (dialog?.kind === 'investment') {
      const investedCents = centsFromInput(values.amount);
      const accountId = values.accountId || accounts[0]?.id;
      const sourceAccount = accounts.find((account) => account.id === accountId);
      if (!sourceAccount) { messageApi.error('Cadastre uma conta para registrar a aplicação'); return; }
      if (investedCents > sourceAccount.balanceCents) { messageApi.error('O valor supera o saldo da conta escolhida'); return; }
      const entry = {
        id: makeId('inv'), name: values.name.trim(), institution: values.institution.trim(),
        type: values.type, contributedCents: investedCents, currentBalanceCents: investedCents,
        appliedAt: values.date.format('YYYY-MM-DD'), lastUpdatedAt: values.date.format('YYYY-MM-DD'),
        liquidity: values.liquidity || 'Não informado', accountId,
      };
      updateState((current) => ({
        ...current,
        investments: [...current.investments, entry],
        investmentMovements: [...(current.investmentMovements || []), { id: makeId('mov'), investmentId: entry.id, type: 'contribution', amountCents: investedCents, date: entry.appliedAt, accountId }],
        accounts: current.accounts.map((account) => account.id === accountId ? { ...account, balanceCents: account.balanceCents - investedCents } : account),
      }));
      messageApi.success('Investimento adicionado');
    }

    if (dialog?.kind === 'movement') {
      const { investment } = dialog.payload;
      const amountCents = centsFromInput(values.amount);
      const contribution = values.movementType === 'contribution';
      if (!contribution && amountCents > investmentBalance(investment)) {
        messageApi.error('O resgate não pode superar o saldo atual');
        return;
      }
      const accountId = values.accountId || investment.accountId || accounts[0]?.id;
      const targetAccount = accounts.find((account) => account.id === accountId);
      if (!targetAccount) { messageApi.error('Cadastre uma conta para registrar a movimentação'); return; }
      if (contribution && amountCents > targetAccount.balanceCents) { messageApi.error('O valor supera o saldo da conta escolhida'); return; }
      const movement = {
        id: makeId('mov'), investmentId: investment.id,
        type: values.movementType, amountCents,
        date: values.date.format('YYYY-MM-DD'), accountId,
      };
      updateState((current) => ({
        ...current,
        investments: current.investments.map((item) => item.id === investment.id
          ? {
            ...item,
            currentBalanceCents: investmentBalance(item) + (contribution ? amountCents : -amountCents),
            contributedCents: (item.contributedCents ?? investmentContributed(item)) + (contribution ? amountCents : 0),
            lastUpdatedAt: movement.date,
          }
          : item),
        investmentMovements: [...(current.investmentMovements || []), movement],
        accounts: current.accounts.map((account) => account.id === accountId
          ? { ...account, balanceCents: account.balanceCents + (contribution ? -amountCents : amountCents) }
          : account),
      }));
      messageApi.success(contribution ? 'Aporte registrado' : 'Resgate registrado');
    }

    if (dialog?.kind === 'update-investment') {
      const application = dialog.payload;
      updateState((current) => ({
        ...current,
        investments: current.investments.map((item) => item.id === application.id
          ? { ...item, currentBalanceCents: centsFromInput(values.amount), lastUpdatedAt: values.date.format('YYYY-MM-DD') }
          : item),
      }));
      messageApi.success('Saldo atualizado');
    }

    if (dialog?.kind === 'installment') {
      if (Number(values.paidCount || 0) > Number(values.count)) {
        messageApi.error('As parcelas pagas não podem superar o total');
        return;
      }
      const totalCents = centsFromInput(values.total);
      const entry = {
        id: makeId('par'), description: values.description.trim(), categoryId: values.categoryId,
        totalCents, totalInstallments: Number(values.count), paidInstallments: Number(values.paidCount || 0),
        installmentCents: Math.floor(totalCents / Number(values.count)),
        firstDueDate: values.date.format('YYYY-MM-DD'), cardId: values.cardId || null, accountId: values.cardId ? null : (values.accountId || accounts[0]?.id),
      };
      updateState((current) => ({ ...current, installments: [...current.installments, entry] }));
      messageApi.success('Parcelamento adicionado');
    }

    if (dialog?.kind === 'account') {
      const entry = {
        id: makeId('acc'), name: values.name.trim(), institution: values.institution.trim(),
        type: values.type, balanceCents: centsFromInput(values.initialBalance || 0),
        asOfDate: values.date.format('YYYY-MM-DD'),
      };
      updateState((current) => ({ ...current, accounts: [...current.accounts, entry] }));
      messageApi.success('Conta adicionada');
    }

    if (dialog?.kind === 'card') {
      const entry = {
        id: makeId('card'), name: values.name.trim(), institution: values.institution.trim(),
        limitCents: centsFromInput(values.limit), closingDay: Number(values.closingDay), dueDay: Number(values.dueDay),
      };
      updateState((current) => ({ ...current, cards: [...current.cards, entry] }));
      messageApi.success('Cartão adicionado');
    }

    if (dialog?.kind === 'category') {
      const entry = {
        id: makeId('cat'), name: values.name.trim(), color: values.color,
        budgetCents: values.budget ? centsFromInput(values.budget) : null,
        kind: 'expense',
      };
      updateState((current) => ({ ...current, categories: [...current.categories, entry] }));
      messageApi.success('Categoria adicionada');
    }

    if (dialog?.kind === 'edit-category') {
      const category = dialog.payload;
      updateState((current) => ({
        ...current,
        categories: current.categories.map((item) => item.id === category.id
          ? { ...item, name: values.name.trim(), color: values.color, budgetCents: values.budget === undefined ? null : centsFromInput(values.budget) }
          : item),
      }));
      messageApi.success('Categoria atualizada');
    }

    if (dialog?.kind === 'transfer') {
      const amountCents = centsFromInput(values.amount);
      if (values.accountFromId === values.accountToId) { messageApi.error('Escolha duas contas diferentes'); return; }
      const source = accounts.find((account) => account.id === values.accountFromId);
      const target = accounts.find((account) => account.id === values.accountToId);
      if (!source || !target) { messageApi.error('Escolha as contas da transferência'); return; }
      if (amountCents > source.balanceCents) { messageApi.error('O valor supera o saldo da conta de origem'); return; }
      const transfer = {
        id: makeId('transfer'), description: values.description?.trim() || 'Transferência entre contas',
        fromAccountId: source.id, toAccountId: target.id,
        amountCents, date: values.date.format('YYYY-MM-DD'),
      };
      updateState((current) => ({
        ...current,
        transfers: [...(current.transfers || []), transfer],
        accounts: current.accounts.map((account) => account.id === source.id
          ? { ...account, balanceCents: account.balanceCents - amountCents }
          : account.id === target.id
            ? { ...account, balanceCents: account.balanceCents + amountCents }
            : account),
      }));
      messageApi.success('Transferência registrada');
    }

    if (dialog?.kind === 'edit-entry') {
      const entry = dialog.payload;
      const isIncome = entry._type === 'income';
      const sourceId = entry.recurrenceSourceId || entry.id;
      const occurrenceMonth = entry.occurrenceMonth || monthKey(entry.dueDate || entry.expectedDate);
      const selectedCard = cards.find((card) => card.id === values.cardId);
      const selectedDate = values.date.format('YYYY-MM-DD');
      const changes = isIncome
        ? {
          description: values.description.trim(), categoryId: values.categoryId,
          expectedCents: centsFromInput(values.amount), expectedDate: selectedDate, dueDate: selectedDate,
          remainingExpectedCents: entry.status === 'partial' ? Math.max(0, centsFromInput(values.amount) - (entry.receivedCents || 0)) : entry.remainingExpectedCents,
        }
        : {
          description: values.description.trim(), categoryId: values.categoryId,
          expectedCents: centsFromInput(values.amount),
          paymentMethod: values.paymentMode || 'direct',
          cardId: values.paymentMode === 'card' ? values.cardId : null,
          accountId: values.paymentMode === 'direct' ? (values.accountId || accounts[0]?.id || null) : null,
          dueDate: values.paymentMode === 'card' && selectedCard ? cardInvoiceDueDate(selectedCard, dayjs(selectedDate)) : selectedDate,
          purchaseDate: selectedDate,
          forecastMethod: values.forecastMethod || entry.forecastMethod || 'manual',
          invoiceId: null,
        };
      const listName = isIncome ? 'incomes' : 'expenses';
      const isRecurring = entry.id !== sourceId || entry.recurrence?.frequency === 'monthly';
      const editFuture = isRecurring && values.editScope === 'future';
      updateState((current) => ({
        ...current,
        [listName]: current[listName].map((item) => {
          if (item.id !== sourceId) return item;
          if (editFuture) {
            const templateChanges = { ...changes };
            delete templateChanges.expectedDate;
            delete templateChanges.dueDate;
            delete templateChanges.purchaseDate;
            delete templateChanges.remainingExpectedCents;
            const occurrences = { ...(item.occurrences || {}) };
            const baseDate = item.startDate || (isIncome ? item.expectedDate : item.dueDate);
            let cursor = dayjs(`${monthKey(baseDate)}-01`);
            const selected = dayjs(`${occurrenceMonth}-01`);
            const snapshot = Object.fromEntries(Object.keys(templateChanges)
              .filter((key) => item[key] !== undefined)
              .map((key) => [key, item[key]]));
            while (cursor.isBefore(selected, 'month')) {
              const key = cursor.format('YYYY-MM');
              occurrences[key] = { ...snapshot, ...(occurrences[key] || {}) };
              cursor = cursor.add(1, 'month');
            }
            Object.keys(occurrences).filter((key) => key >= occurrenceMonth).forEach((key) => {
              const currentOccurrence = occurrences[key];
              if (hasSettledOccurrence(currentOccurrence, isIncome ? 'income' : 'expense')) return;
              const updated = { ...currentOccurrence, ...templateChanges };
              if (isIncome && updated.status === 'partial') {
                updated.remainingExpectedCents = Math.max(0, updated.expectedCents - (updated.receivedCents || 0));
              }
              occurrences[key] = updated;
            });
            occurrences[occurrenceMonth] = {
              ...(occurrences[occurrenceMonth] || {}),
              ...templateChanges,
              ...(isIncome && entry.status === 'partial' ? { remainingExpectedCents: changes.remainingExpectedCents } : {}),
            };
            return { ...item, ...templateChanges, occurrences };
          }
          return isRecurring
            ? { ...item, occurrences: { ...(item.occurrences || {}), [occurrenceMonth]: { ...(item.occurrences?.[occurrenceMonth] || {}), ...changes } } }
            : { ...item, ...changes };
        }),
      }));
      messageApi.success('Lançamento atualizado');
    }

    if (dialog?.kind === 'settle') {
      const entry = dialog.payload;
      const paidCents = centsFromInput(values.amount);
      const listName = entry._type === 'income' ? 'incomes' : 'expenses';
      const sourceId = entry.recurrenceSourceId || entry.id;
      const occurrenceMonth = monthKey(entry.dueDate || entry.expectedDate);
      const actualCents = entry._type === 'expense' ? centsFromInput(values.actualTotal) : null;
      const receivedCents = values.zeroReceived ? 0 : (entry.receivedCents || 0) + paidCents;
      if (entry._type === 'income' && paidCents === 0 && !values.zeroReceived && entry.expectedCents > (entry.receivedCents || 0)) {
        messageApi.error('Informe o valor recebido ou confirme o recebimento de R$ 0,00');
        return;
      }
      if (entry._type === 'expense') {
        if (actualCents < (entry.paidCents || 0)) {
          messageApi.error('O valor real não pode ser menor que o que já foi pago');
          return;
        }
        const remainingCents = Math.max(0, actualCents - (entry.paidCents || 0));
        if (paidCents > remainingCents) {
          messageApi.error('O pagamento não pode superar o valor que falta');
          return;
        }
        if (paidCents === 0 && remainingCents > 0) {
          messageApi.error('Informe um pagamento maior que zero');
          return;
        }
      }
      const nextReceivedCents = receivedCents;
      const nextPaidCents = Math.min(actualCents ?? Number.MAX_SAFE_INTEGER, (entry.paidCents || 0) + paidCents);
      const changes = entry._type === 'income'
        ? { receivedCents: nextReceivedCents, remainingExpectedCents: Math.max(0, entry.expectedCents - nextReceivedCents), receivedDate: values.date.format('YYYY-MM-DD'), status: values.zeroReceived || nextReceivedCents >= entry.expectedCents ? 'received' : 'partial' }
        : { actualCents, paidCents: nextPaidCents, paidDate: values.date.format('YYYY-MM-DD'), status: nextPaidCents >= actualCents ? 'paid' : 'partial' };
      const accountId = values.accountId || entry.accountId || accounts[0]?.id;
      if (entry.installmentId) {
        const installmentNumber = entry.installmentNumber;
        const payment = {
          ...(state.installments.find((item) => item.id === entry.installmentId)?.payments?.[installmentNumber] || {}),
          actualCents,
          paidCents: nextPaidCents,
          paidDate: values.date.format('YYYY-MM-DD'),
          accountId,
        };
        updateState((current) => ({
          ...current,
          installments: current.installments.map((item) => item.id === entry.installmentId
            ? { ...item, payments: { ...(item.payments || {}), [installmentNumber]: payment } }
            : item),
          accounts: (current.accounts || []).map((account) => account.id === accountId
            ? { ...account, balanceCents: account.balanceCents - paidCents }
            : account),
        }));
        messageApi.success('Pagamento da parcela registrado');
        closeDialog();
        return;
      }
      updateState((current) => ({
        ...current,
        [listName]: current[listName].map((item) => {
          if (item.id !== sourceId) return item;
          if (entry.id !== sourceId) {
            return { ...item, occurrences: { ...(item.occurrences || {}), [occurrenceMonth]: { ...(item.occurrences?.[occurrenceMonth] || {}), ...changes } } };
          }
          return { ...item, ...changes, accountId };
        }),
        accounts: (current.accounts || []).map((account) => account.id === accountId
          ? { ...account, balanceCents: account.balanceCents + (entry._type === 'income' ? (values.zeroReceived ? 0 : paidCents) : -paidCents) }
          : account),
      }));
      messageApi.success(entry._type === 'income' ? 'Recebimento registrado' : 'Pagamento registrado');
    }

    if (dialog?.kind === 'invoice') {
      const invoice = dialog.payload;
      const existing = state.invoices || [];
      const actualCents = centsFromInput(values.actualTotal);
      const paidNow = centsFromInput(values.paidNow || 0);
      const current = existing.find((item) => item.id === invoice.id) || {
        id: invoice.id, cardId: invoice.cardId, dueDate: invoice.dueDate,
        competence: monthKey(invoice.dueDate), projectedCents: invoice.projectedCents,
        paidCents: 0,
      };
      if (actualCents < (current.paidCents || 0)) {
        messageApi.error('O total real não pode ser menor que o que já foi pago');
        return;
      }
      if (paidNow > Math.max(0, actualCents - (current.paidCents || 0))) {
        messageApi.error('O pagamento não pode superar o saldo da fatura');
        return;
      }
      const changed = { ...current, actualCents, paidCents: Math.min(actualCents, (current.paidCents || 0) + paidNow), status: paidNow ? 'partial' : (current.status || 'pending') };
      if (changed.paidCents >= actualCents) changed.status = 'paid';
      const fullyPaid = actualCents > 0 && changed.paidCents >= actualCents;
      updateState((currentState) => ({
        ...currentState,
        invoices: [...(currentState.invoices || []).filter((item) => item.id !== invoice.id), changed],
        installments: fullyPaid ? (currentState.installments || []).map((plan) => {
          const item = (invoice.items || []).find((line) => line.installmentId === plan.id);
          if (!item || !item.installmentNumber) return plan;
          const installmentNumber = item.installmentNumber;
          return {
            ...plan,
            payments: {
              ...(plan.payments || {}),
              [installmentNumber]: {
                ...(plan.payments?.[installmentNumber] || {}),
                actualCents: item.projectedCents,
                paidCents: item.projectedCents,
                paidDate: values.date.format('YYYY-MM-DD'),
                accountId: values.accountId || accounts[0]?.id,
              },
            },
          };
        }) : currentState.installments,
        accounts: (currentState.accounts || []).map((account) => account.id === (values.accountId || accounts[0]?.id)
          ? { ...account, balanceCents: account.balanceCents - paidNow }
          : account),
      }));
      messageApi.success('Fatura atualizada');
    }

    closeDialog();
  };

  const registerIncome = (income) => openDialog('settle', { ...income, _type: 'income' });
  const registerExpense = (expense) => openDialog('settle', { ...expense, _type: 'expense' });

  const deleteEntry = (entry, type) => {
    const sourceId = entry.recurrenceSourceId || entry.id;
    const occurrenceMonth = entry.occurrenceMonth || monthKey(entry.dueDate || entry.expectedDate);
    const isRecurring = entry.id !== sourceId || entry.recurrence?.frequency === 'monthly';
    const listName = type === 'income' ? 'incomes' : 'expenses';
    updateState((current) => ({
      ...current,
      [listName]: isRecurring
        ? current[listName].map((item) => item.id === sourceId
          ? { ...item, occurrences: { ...(item.occurrences || {}), [occurrenceMonth]: { ...(item.occurrences?.[occurrenceMonth] || {}), status: 'cancelled' } } }
          : item)
        : current[listName].filter((item) => item.id !== entry.id),
    }));
    messageApi.success(isRecurring ? 'Ocorrência cancelada' : 'Lançamento excluído');
  };

  const endRecurrence = (entry, type) => {
    const sourceId = entry.recurrenceSourceId || entry.id;
    const occurrenceMonth = entry.occurrenceMonth || monthKey(entry.dueDate || entry.expectedDate);
    const endDate = dayjs(`${occurrenceMonth}-01`).endOf('month').format('YYYY-MM-DD');
    const listName = type === 'income' ? 'incomes' : 'expenses';
    updateState((current) => ({
      ...current,
      [listName]: current[listName].map((item) => {
        if (item.id !== sourceId) return item;
        const occurrences = Object.fromEntries(Object.entries(item.occurrences || {})
          .filter(([key, occurrence]) => key <= occurrenceMonth || hasSettledOccurrence(occurrence, type)));
        return { ...item, occurrences, recurrence: { ...(item.recurrence || {}), frequency: 'monthly', endDate } };
      }),
    }));
    messageApi.success('Recorrência encerrada após este mês');
  };

  const resetDemo = () => {
    return updateState(createFinanceSeed()).then((synced) => {
      if (synced) messageApi.success('Demonstração restaurada e sincronizada');
    });
  };

  const exportCsv = () => {
    const headers = ['Tipo', 'Descrição', 'Categoria', 'Vencimento', 'Previsto', 'Realizado', 'Situação'];
    const categoryName = (id) => categories.find((category) => category.id === id)?.name || 'Sem categoria';
    const lines = [
      ...incomeRows.map((item) => [
        'Receita', item.description, categoryName(item.categoryId), item.dueDate || item.expectedDate,
        valueFromCents(item.expectedCents), valueFromCents(item.receivedCents), statusLabels[item.status] || item.status,
      ]),
      ...expenseRows.map((item) => [
        'Despesa', item.description, categoryName(item.categoryId), item.dueDate,
        valueFromCents(item.expectedCents), valueFromCents(item.actualCents ?? item.paidCents), statusLabels[item.status] || item.status,
      ]),
    ];
    const csv = [headers, ...lines].map((line) => line.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';')).join('\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `folego-${month}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    messageApi.success('Relatório CSV exportado');
  };

  const incomeRows = (summary.income.items || []).filter((item) => item.status !== 'cancelled');
  const expenseRows = [
    ...(summary.directExpenses || []),
    ...(summary.invoices || []).flatMap((invoice) => invoice.items || []),
  ].filter((item) => item.status !== 'cancelled');
  const nextItems = [
    ...(summary.directExpenses || []).filter((item) => item.status !== 'paid' && item.status !== 'cancelled').map((item) => ({ ...item, _type: 'expense' })),
    ...invoices.filter((item) => (item.pendingCents || 0) > 0).map((item) => ({ ...item, description: `${cards.find((card) => card.id === item.cardId)?.name || 'Cartão'} · fatura`, _type: 'invoice' })),
  ].filter((item) => monthKey(item.dueDate) === month).sort((a, b) => dayjs(a.dueDate).valueOf() - dayjs(b.dueDate).valueOf()).slice(0, 5);

  const recentRows = [...incomeRows.map((item) => ({ ...item, _type: 'income', date: item.dueDate || item.expectedDate })), ...expenseRows.map((item) => ({ ...item, _type: 'expense', date: item.dueDate }))]
    .filter((item) => item.date)
    .sort((a, b) => dayjs(b.date).valueOf() - dayjs(a.date).valueOf())
    .slice(0, 5);

  const renderTransactions = (rows, type) => {
    if (!rows.length) return <EmptyRows>{type === 'income' ? 'Nenhuma receita prevista neste mês.' : 'Nenhuma despesa prevista neste mês.'}</EmptyRows>;
    return (
      <div className="finance-table-wrap">
        <table className="finance-table">
          <thead><tr><th>Descrição</th><th>Categoria</th><th>Vencimento</th><th>Previsto</th><th>Realizado</th><th>Situação</th><th aria-label="Ações" /></tr></thead>
          <tbody>{rows.map((item) => {
            const category = categories.find((categoryItem) => categoryItem.id === item.categoryId);
            const realized = type === 'income' ? item.receivedCents : (item.actualCents ?? item.paidCents ?? 0);
            const dueDate = item.dueDate || item.expectedDate;
            const remaining = type === 'income'
              ? Math.max(0, item.expectedCents - (item.receivedCents || 0))
              : Math.max(0, (item.actualCents ?? item.expectedCents) - (item.paidCents || 0));
            const dateIsPast = dayjs(dueDate).isBefore(dayjs(), 'day');
            const status = dateIsPast && remaining > 0 && !['cancelled', 'received', 'paid'].includes(item.status)
              ? 'overdue'
              : type === 'income' && item.receivedCents > 0 && item.receivedCents < item.expectedCents ? 'partial' : item.status;
            const canSettle = type === 'income' ? status !== 'received' : item.paymentMethod !== 'card' && status !== 'paid';
            const itemInvoice = type === 'expense' && item.paymentMethod === 'card'
              ? invoices.find((invoice) => invoice.items?.some((line) => line.id === item.id))
              : null;
            const hasSettledMoney = type === 'income' ? (item.receivedCents || 0) > 0 : (item.paidCents || 0) > 0;
            const canEdit = !item.installmentId && !hasSettledMoney && itemInvoice?.actualCents == null;
            const recurring = item.recurrence?.frequency === 'monthly' || Boolean(item.recurrenceSourceId);
            const canEndRecurrence = recurring && (item.occurrenceMonth || monthKey(dueDate)) >= monthKey(dayjs());
            const hasRowActions = canSettle || canEdit || canEndRecurrence;
            return (
              <tr key={item.id}>
                <td data-label="Descrição"><span className="finance-table-primary">{item.description}</span><span className="finance-table-secondary">{type === 'income' ? 'Entrada' : item.paymentMethod === 'card' ? (cards.find((card) => card.id === item.cardId)?.name || 'Cartão') : 'Cobrança direta'}</span></td>
                <td data-label="Categoria"><span className="finance-category-label"><i style={{ background: category?.color || '#9bb9ad' }} />{category?.name || 'Sem categoria'}</span></td>
                <td data-label="Vencimento">{dateLabel(dueDate)}</td>
                <td data-label="Previsto" className="finance-number">{amount(item.expectedCents)}</td>
                <td data-label="Realizado" className="finance-number">{realized ? amount(realized) : '—'}</td>
                <td data-label="Situação"><StatusPill status={status} /></td>
                {hasRowActions && <td aria-label="Ações" data-label="Ações">
                  <div className="finance-row-actions">
                    {canSettle && <Button size="small" type="text" className="finance-row-action" onClick={() => type === 'income' ? registerIncome(item) : registerExpense(item)}>{type === 'income' ? 'Receber' : 'Pagar'}</Button>}
                    {canEdit && <Button type="text" size="small" aria-label={`Editar ${item.description}`} onClick={() => openDialog('edit-entry', { ...item, _type: type })}><EditOutlined /></Button>}
                    {canEdit && <Popconfirm title={recurring ? 'Cancelar só esta ocorrência?' : 'Excluir este lançamento?'} okText={recurring ? 'Cancelar ocorrência' : 'Excluir'} cancelText="Voltar" onConfirm={() => deleteEntry(item, type)}><Button type="text" size="small" danger aria-label={`Excluir ${item.description}`}><DeleteOutlined /></Button></Popconfirm>}
                    {canEndRecurrence && <Popconfirm title="Encerrar a recorrência após este mês?" description="A ocorrência atual fica no histórico; ocorrências futuras já pagas ou recebidas também serão preservadas." okText="Encerrar futuras" cancelText="Voltar" onConfirm={() => endRecurrence(item, type)}><Button type="link" size="small">Parar recorrência</Button></Popconfirm>}
                  </div>
                </td>}
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    );
  };

  const openNewEntry = (kind = 'expense') => openDialog(kind);
  const pageAction = route === '/investimentos'
    ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openDialog('investment')}>Nova aplicação</Button>
    : route === '/parcelamentos'
      ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openDialog('installment')}>Novo parcelamento</Button>
      : route === '/receitas'
        ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openNewEntry('income')}>Nova receita</Button>
        : route === '/despesas'
          ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openNewEntry('expense')}>Nova despesa</Button>
          : route === '/contas'
            ? <div className="finance-action-group"><Button onClick={() => openDialog('transfer')} icon={<SwapOutlined />}>Transferir</Button><Button onClick={() => openDialog('account')} icon={<BankOutlined />}>Nova conta</Button><Button type="primary" onClick={() => openDialog('card')} icon={<CreditCardOutlined />}>Novo cartão</Button></div>
              : route === '/configuracoes'
                ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openDialog('category')}>Nova categoria</Button>
                : route === '/relatorios'
                  ? <Button icon={<DownloadOutlined />} onClick={exportCsv}>Exportar CSV</Button>
                  : <Button type="primary" icon={<PlusOutlined />} onClick={() => openNewEntry('expense')}>Novo lançamento</Button>;

  const renderDashboard = () => (
    <>
      <section className="finance-balance-band" aria-label="Resumo do mês">
        <div className="finance-balance-band__main">
          <div className="finance-balance-band__label"><span className="finance-balance-dot" /> Sobra prevista em {parseMonth(month).format('MMMM')}</div>
          <strong>{amount(summary.monthlyRemainderCents)}</strong>
          <p>Depois das receitas e despesas previstas para este mês.</p>
          <div className="finance-balance-band__actions">
            <Button className="balance-primary-action" icon={<PlusOutlined />} onClick={() => openNewEntry('expense')}>Adicionar despesa</Button>
            <Button className="balance-secondary-action" onClick={() => navigate('/planejamento')}>Ver planejamento <ArrowRightOutlined /></Button>
          </div>
        </div>
        <div className="finance-balance-band__side">
          <div><span>Saldo nas contas</span><strong>{amount(accounts.reduce((sum, account) => sum + (account.balanceCents || 0), 0))}</strong></div>
          <div><span>Saldo final projetado</span><strong>{amount(summary.endingBalanceCents)}</strong></div>
          <div className="finance-balance-band__rule" />
          <div className="finance-balance-band__explain"><CalendarOutlined /> A projeção considera só valores que ainda não entraram ou saíram.</div>
        </div>
      </section>

      <section className="finance-metrics-grid" aria-label="Indicadores do mês">
        <Metric label="Receitas previstas" value={amount(summary.income.projectedCents)} hint={`${amount(summary.income.receivedCents)} recebidos`} tone="income" icon={<ArrowDownOutlined />} />
        <Metric label="Despesas previstas" value={amount(summary.expenses.projectedCents)} hint={`${amount(summary.expenses.paidCents)} pagos`} tone="expense" icon={<ArrowUpOutlined />} />
        <Metric label="Contas a vencer" value={amount(summary.expenses.pendingCents)} hint={`${nextItems.length} compromissos próximos`} tone="neutral" icon={<ClockCircleOutlined />} />
        <Metric label="Patrimônio investido" value={amount(investments.reduce((sum, item) => sum + (item.currentBalanceCents ?? item.balanceCents ?? 0), 0))} hint={`${investments.length} aplicações`} tone="neutral" icon={<RiseOutlined />} />
      </section>

      <section className="finance-dashboard-grid">
        <article className="finance-panel finance-panel--wide">
          <SectionHeading title="Entradas e saídas" detail="Seis meses de projeção" action={<Button type="text" onClick={() => navigate('/relatorios')}>Ver relatório <ArrowRightOutlined /></Button>} />
          <CashflowChart months={sixMonthForecast.map((item) => ({ label: shortMonth(item.monthKey), income: item.income?.projectedCents || 0, expenses: item.expenses?.projectedCents || 0 }))} />
        </article>
        <article className="finance-panel">
          <SectionHeading title="Para onde vai" detail="Despesas por categoria" />
          <CategoryChart categories={summary.categoryTotals || []} />
        </article>
      </section>

      <section className="finance-dashboard-grid finance-dashboard-grid--bottom">
        <article className="finance-panel finance-panel--wide">
          <SectionHeading title="Movimentações do mês" detail="Previsões e confirmações mais recentes" action={<Button type="text" onClick={() => navigate('/despesas')}>Ver todas <ArrowRightOutlined /></Button>} />
          {recentRows.length ? (
            <div className="finance-recent-list">{recentRows.map((item) => {
              const isIncome = item._type === 'income';
              return <div className="finance-recent-row" key={`${item._type}-${item.id}`}>
                <span className={`finance-recent-icon ${isIncome ? 'is-income' : ''}`}>{isIncome ? <ArrowDownOutlined /> : <ArrowUpOutlined />}</span>
                <span className="finance-recent-description"><strong>{item.description}</strong><small>{isIncome ? 'Receita' : 'Despesa'} · {dateLabel(item.date)}</small></span>
                <span className={`finance-recent-value ${isIncome ? 'is-income' : ''}`}>{isIncome ? '+' : '−'}{amount(isIncome ? item.expectedCents : (item.actualCents ?? item.expectedCents))}</span>
                <StatusPill status={item.status} />
              </div>;
            })}</div>
          ) : <EmptyRows />}
        </article>
        <article className="finance-panel">
          <SectionHeading title="Próximos vencimentos" detail="Contas e faturas deste mês" action={<Button type="text" onClick={() => navigate('/contas')}>Calendário <ArrowRightOutlined /></Button>} />
          {nextItems.length ? <div className="finance-due-list">{nextItems.map((item) => (
            <div className={`finance-due-row ${dayjs(item.dueDate).isBefore(dayjs(), 'day') ? 'is-overdue' : ''}`} key={item.id}>
              <div className="finance-due-date"><strong>{dayjs(item.dueDate).format('DD')}</strong><small>{shortMonth(item.dueDate)}</small></div>
              <div className="finance-due-info"><strong>{item.description}</strong><small>{dayjs(item.dueDate).isBefore(dayjs(), 'day') ? 'Atrasado' : item._type === 'invoice' ? 'Fatura de cartão' : 'Cobrança direta'}</small></div>
              <strong className="finance-due-value">{amount(item.pendingCents ?? item.expectedCents)}</strong>
            </div>
          ))}</div> : <EmptyRows>Sem vencimentos pendentes neste mês.</EmptyRows>}
        </article>
      </section>
    </>
  );

  const renderIncomes = () => (
    <>
      <section className="finance-metrics-grid finance-metrics-grid--three">
        <Metric label="Previsão original" value={amount(summary.income.expectedCents)} hint="Antes dos recebimentos confirmados" tone="income" />
        <Metric label="Projeção atualizada" value={amount(summary.income.projectedCents)} hint={`${amount(summary.income.receivedCents)} já recebidos`} tone="neutral" />
        <Metric label="Ainda esperado" value={amount(summary.income.pendingCents)} hint="Pode receber parcialmente" tone="neutral" />
      </section>
      <article className="finance-panel finance-panel--table">
        <SectionHeading title={`Receitas de ${monthLabel}`} detail="O valor recebido fica separado da previsão original." />
        {renderTransactions(incomeRows, 'income')}
      </article>
      <article className="finance-panel finance-panel--note"><strong>Previsões recorrentes</strong><p>Salário e outras receitas mensais aparecem nos meses seguintes. Ao confirmar um recebimento, a previsão original fica preservada para comparação.</p></article>
    </>
  );

  const renderExpenses = () => (
    <>
      <section className="finance-metrics-grid finance-metrics-grid--three">
        <Metric label="Previsão original" value={amount(summary.expenses.expectedCents)} hint="Inclui cobranças diretas e faturas" tone="expense" />
        <Metric label="Projeção atualizada" value={amount(summary.expenses.projectedCents)} hint={`${amount(summary.expenses.paidCents)} já pagos`} tone="neutral" />
        <Metric label="Em aberto" value={amount(summary.expenses.pendingCents)} hint="Contas e faturas pendentes" tone="neutral" />
      </section>
      <article className="finance-panel finance-panel--table">
        <SectionHeading title={`Despesas de ${monthLabel}`} detail="Compras no cartão aparecem por item; o caixa considera a fatura uma única vez." />
        {renderTransactions(expenseRows, 'expense')}
      </article>
      <div className="finance-two-panels">
        <article className="finance-panel">
          <SectionHeading title="Cobranças diretas" detail="Pix, boleto, débito e dinheiro" />
          <div className="finance-inline-stat"><span>Previsto</span><strong>{amount(summary.expenses.directCents)}</strong></div>
        </article>
        <article className="finance-panel">
          <SectionHeading title="Faturas de cartão" detail="Pagamentos agrupados pelo vencimento" />
          <div className="finance-inline-stat"><span>Previsto</span><strong>{amount(summary.expenses.invoiceCents)}</strong></div>
        </article>
      </div>
    </>
  );

  const renderInstallments = () => (
    <>
      <section className="finance-metrics-grid finance-metrics-grid--three">
        <Metric label="Saldo parcelado" value={amount(installments.reduce((sum, item) => sum + installmentRemainingCents(item), 0))} hint="Compras ainda não quitadas" tone="expense" />
        <Metric label="Parcelas ativas" value={String(installments.filter((item) => installmentCompletedCount(item) < installmentCount(item)).length).padStart(2, '0')} hint="Compromissos futuros" tone="neutral" />
        <Metric label="Compromisso no mês" value={amount(installments.reduce((sum, item) => sum + Array.from({ length: Math.max(0, installmentCount(item) - installmentBasePaidCount(item)) }, (_, offset) => installmentBasePaidCount(item) + offset + 1).reduce((monthTotal, index) => {
          const dueDate = dayjs(item.firstDueDate).add(index - 1, 'month');
          const payment = item.payments?.[index] || {};
          return monthTotal + (monthKey(dueDate) === month ? Math.max(0, (payment.actualCents ?? installmentValueCents(item, index)) - (payment.paidCents || 0)) : 0);
        }, 0), 0))} hint="Parcelas ainda abertas" tone="neutral" />
      </section>
      <article className="finance-panel finance-panel--table">
        <SectionHeading title="Suas compras parceladas" detail="A última parcela absorve diferenças de arredondamento." />
        {installments.length ? <div className="finance-table-wrap"><table className="finance-table finance-table--installments"><thead><tr><th>Compra</th><th>Cartão</th><th>Progresso</th><th>Parcela</th><th>Restante</th><th>Último vencimento</th></tr></thead><tbody>{installments.map((item) => {
          const totalCount = installmentCount(item);
          const paidCount = installmentCompletedCount(item);
          const lastDate = dayjs(item.firstDueDate).add(totalCount - 1, 'month').format('YYYY-MM-DD');
          const remaining = installmentRemainingCents(item);
          return <tr key={item.id}><td data-label="Compra"><span className="finance-table-primary">{item.description}</span><span className="finance-table-secondary">{categories.find((cat) => cat.id === item.categoryId)?.name || 'Sem categoria'}</span></td><td data-label="Cartão">{cards.find((card) => card.id === item.cardId)?.name || 'Débito/conta'}</td><td data-label="Progresso"><div className="finance-progress-cell"><Progress percent={Math.round((paidCount / totalCount) * 100)} size="small" showInfo={false} /><span>{paidCount}/{totalCount}</span></div></td><td data-label="Parcela" className="finance-number">{amount(installmentValueCents(item, paidCount + 1))}</td><td data-label="Restante" className="finance-number">{amount(remaining)}</td><td data-label="Último vencimento">{dateLabel(lastDate)}</td></tr>;
        })}</tbody></table></div> : <EmptyRows>Nenhum parcelamento cadastrado.</EmptyRows>}
      </article>
      <article className="finance-panel"><SectionHeading title="Compromisso futuro" detail="Parcelas incluídas na projeção de caixa do cartão." /><div className="finance-month-strip">{yearForecast.slice(0, 6).map((item) => <div className="finance-month-item" key={item.monthKey}><span>{titleCase(parseMonth(item.monthKey).format('MMM'))}</span><strong>{amount(item.expenses?.installmentCents || 0)}</strong><small>em parcelas</small></div>)}</div></article>
    </>
  );

  const renderPlanning = () => (
    <>
      <section className="finance-planning-callout">
        <div><span className="finance-planning-icon"><CalendarOutlined /></span><div><strong>Planejamento de caixa para 12 meses</strong><p>O mês de vencimento define quando cada compromisso pesa no orçamento.</p></div></div>
        <div className="finance-planning-legend"><span><i className="legend-income" />Receitas</span><span><i className="legend-expense" />Despesas</span><span><i className="legend-free" />Sobra</span></div>
      </section>
      <article className="finance-panel finance-panel--table">
        <SectionHeading title="Projeção mês a mês" detail="A projeção atualizada usa recebimentos e pagamentos já confirmados." />
        <div className="finance-forecast-list">{yearForecast.map((item) => {
          const period = item.monthKey;
          const deficit = item.monthlyRemainderCents < 0;
          return <div className={`finance-forecast-row ${deficit ? 'is-deficit' : ''}`} key={period}>
            <div className="finance-forecast-month"><strong>{titleCase(parseMonth(period).format('MMMM'))}</strong><small>{parseMonth(period).format('YYYY')}</small></div>
            <div className="finance-forecast-value"><span>Receitas previstas</span><strong>{amount(item.income?.projectedCents)}</strong></div>
            <div className="finance-forecast-value"><span>Despesas previstas</span><strong>{amount(item.expenses?.projectedCents)}</strong></div>
            <div className="finance-forecast-value"><span>Sobra do mês</span><strong>{amount(item.monthlyRemainderCents)}</strong></div>
            <div className="finance-forecast-value finance-forecast-value--balance"><span>Saldo final</span><strong>{amount(item.endingBalanceCents)}</strong></div>
          </div>;
        })}</div>
      </article>
      <article className="finance-panel finance-panel--note"><strong>Como ler esta projeção</strong><p>O saldo final começa no saldo atual das contas e soma apenas entradas e saídas futuras pendentes. Receitas já recebidas e pagamentos já realizados não entram de novo.</p></article>
    </>
  );

  const renderInvestments = () => {
    const invested = investments.reduce((sum, item) => sum + netInvestmentContributed(state, item), 0);
    const balance = investments.reduce((sum, item) => sum + investmentBalance(item), 0);
    const movementRows = [...(state.investmentMovements || [])].sort((a, b) => dayjs(b.date).valueOf() - dayjs(a.date).valueOf()).slice(0, 5);
    return <>
      <section className="finance-metrics-grid finance-metrics-grid--three">
        <Metric label="Saldo investido" value={amount(balance)} hint={`${investments.length} aplicações`} tone="income" />
        <Metric label="Total aportado" value={amount(invested)} hint="Aportes separados de rendimentos" tone="neutral" />
        <Metric label="Rendimento acumulado" value={amount(balance - invested)} hint="Saldo atualizado menos aportes" tone="neutral" />
      </section>
      <article className="finance-panel finance-panel--table">
        <SectionHeading title="Suas aplicações" detail="Atualize o saldo manualmente quando quiser registrar a evolução." />
        {investments.length ? <div className="finance-table-wrap"><table className="finance-table"><thead><tr><th>Aplicação</th><th>Instituição</th><th>Tipo</th><th>Saldo atual</th><th>Rendimento</th><th>Atualizado</th><th>Ações</th></tr></thead><tbody>{investments.map((item) => <tr key={item.id}><td data-label="Aplicação"><span className="finance-table-primary">{item.name}</span><span className="finance-table-secondary">Liquidez: {item.liquidity || 'não informada'}</span></td><td data-label="Instituição">{item.institution}</td><td data-label="Tipo"><Tag>{item.type}</Tag></td><td data-label="Saldo atual" className="finance-number">{amount(investmentBalance(item))}</td><td data-label="Rendimento" className="finance-number">{amount(investmentBalance(item) - netInvestmentContributed(state, item))}</td><td data-label="Atualizado">{dateLabel(item.lastUpdatedAt || item.updatedAt || item.appliedAt)}</td><td data-label="Ações"><div className="finance-investment-actions"><Button type="link" size="small" onClick={() => openDialog('movement', { investment: item, movementType: 'contribution' })}>Aportar</Button><Button type="link" size="small" onClick={() => openDialog('movement', { investment: item, movementType: 'withdrawal' })}>Resgatar</Button><Button type="text" size="small" onClick={() => openDialog('update-investment', item)}>Atualizar saldo</Button></div></td></tr>)}</tbody></table></div> : <EmptyRows>Nenhum investimento cadastrado.</EmptyRows>}
      </article>
      <article className="finance-panel"><SectionHeading title="Movimentações recentes" detail="Aportes e resgates não entram como receita ou despesa." />{movementRows.length ? <div className="finance-recent-list">{movementRows.map((movement) => {
        const investment = investments.find((item) => item.id === movement.investmentId);
        const contribution = movement.type === 'contribution';
        return <div className="finance-recent-row" key={movement.id}><span className={`finance-recent-icon ${contribution ? 'is-income' : ''}`}>{contribution ? <ArrowDownOutlined /> : <ArrowUpOutlined />}</span><span className="finance-recent-description"><strong>{investment?.name || 'Investimento'}</strong><small>{contribution ? 'Aporte' : 'Resgate'} · {dateLabel(movement.date)}</small></span><span className={`finance-recent-value ${contribution ? 'is-income' : ''}`}>{contribution ? '+' : '−'}{amount(movement.amountCents)}</span></div>;
      })}</div> : <EmptyRows>Nenhuma movimentação registrada.</EmptyRows>}</article>
      <article className="finance-panel finance-panel--note"><strong>Rendimentos sem confundir com aportes</strong><p>O rendimento mostrado é a diferença entre o saldo atualizado e o total aportado. Registre resgates antes de usar esse número como rentabilidade real.</p></article>
    </>;
  };

  const renderAccounts = () => (
    <>
      <section className="finance-metrics-grid finance-metrics-grid--three">
        <Metric label="Saldo nas contas" value={amount(accounts.reduce((sum, item) => sum + (item.balanceCents || 0), 0))} hint={`${accounts.length} contas cadastradas`} tone="income" icon={<WalletOutlined />} />
        <Metric label="Limite disponível" value={amount(cards.reduce((sum, card) => sum + Math.max(0, (card.limitCents || 0) - cardUsedCents(state, card.id)), 0))} hint={`Em ${cards.length} cartões`} tone="neutral" icon={<CreditCardOutlined />} />
        <Metric label="Faturas em aberto" value={amount(invoices.reduce((sum, invoice) => sum + (invoice.pendingCents || 0), 0))} hint="Compras contabilizadas pelos itens" tone="expense" icon={<BankOutlined />} />
      </section>
      <div className="finance-two-panels finance-two-panels--accounts">
        <article className="finance-panel"><SectionHeading title="Contas" detail="Saldos atuais informados manualmente" />{accounts.length ? <div className="finance-account-list">{accounts.map((account) => <div className="finance-account-row" key={account.id}><span className="finance-account-icon"><BankOutlined /></span><span className="finance-account-copy"><strong>{account.name}</strong><small>{account.institution} · {account.type}</small></span><strong>{amount(account.balanceCents)}</strong></div>)}</div> : <EmptyRows>Nenhuma conta cadastrada.</EmptyRows>}</article>
        <article className="finance-panel"><SectionHeading title="Cartões e faturas" detail="Compras aparecem nos relatórios; faturas no orçamento de caixa." />{cards.length ? cards.map((card) => {
          const cardInvoices = invoices.filter((invoice) => invoice.cardId === card.id);
          const used = cardUsedCents(state, card.id);
          const available = Math.max(0, (card.limitCents || 0) - used);
          return <div className="finance-card-summary" key={card.id}><div className="finance-card-summary__top"><span className="finance-card-visual"><CreditCardOutlined /></span><div><strong>{card.name}</strong><small>{card.institution} · vence dia {card.dueDay}</small></div><span className="finance-card-limit">{amount(available)} <small>disponível</small></span></div><Progress percent={card.limitCents ? Math.min(100, Math.round((used / card.limitCents) * 100)) : 0} showInfo={false} size="small" /><div className="finance-card-invoices">{cardInvoices.length ? cardInvoices.slice(0, 2).map((invoice) => <div key={invoice.id}><span>Fatura · {dateLabel(invoice.dueDate)}</span><strong>{amount(invoice.projectedCents)}</strong><Button type="link" size="small" onClick={() => openDialog('invoice', invoice)}>Conciliar</Button></div>) : <small>Sem faturas neste período.</small>}</div></div>;
        }) : <EmptyRows>Nenhum cartão cadastrado.</EmptyRows>}</article>
      </div>
      {(state.transfers || []).length > 0 && <article className="finance-panel"><SectionHeading title="Transferências recentes" detail="Movimentações internas não entram como receita ou despesa." /><div className="finance-recent-list">{[...state.transfers].sort((a, b) => dayjs(b.date).valueOf() - dayjs(a.date).valueOf()).slice(0, 5).map((item) => <div className="finance-recent-row" key={item.id}><span className="finance-recent-icon"><SwapOutlined /></span><span className="finance-recent-description"><strong>{item.description}</strong><small>{accounts.find((account) => account.id === item.fromAccountId)?.name || 'Conta'} → {accounts.find((account) => account.id === item.toAccountId)?.name || 'Conta'} · {dateLabel(item.date)}</small></span><span className="finance-recent-value">{amount(item.amountCents)}</span></div>)}</div></article>}
    </>
  );

  const renderReports = () => (
    <>
      <section className="finance-metrics-grid finance-metrics-grid--three">
        <Metric label="Renda poupada" value={`${summary.income.projectedCents ? Math.max(0, Math.round((summary.monthlyRemainderCents / summary.income.projectedCents) * 100)) : 0}%`} hint={`Sobra de ${amount(summary.monthlyRemainderCents)}`} tone="income" />
        <Metric label="Despesas fixas e parcelas" value={amount(expenseRows.filter((item) => ['fixed', 'installment'].includes(item.kind)).reduce((sum, item) => sum + (item.expectedCents || 0), 0))} hint="Compromissos recorrentes" tone="neutral" />
        <Metric label="Diferença da previsão" value={amount(expenseRows.reduce((sum, item) => sum + ((item.actualCents ?? item.expectedCents) - item.expectedCents), 0))} hint="Realizado comparado ao previsto" tone="neutral" />
      </section>
      <section className="finance-dashboard-grid">
        <article className="finance-panel finance-panel--wide"><SectionHeading title="Receitas e despesas" detail="Seis meses de projeção" /><CashflowChart months={sixMonthForecast.map((item) => ({ label: shortMonth(item.monthKey), income: item.income?.projectedCents || 0, expenses: item.expenses?.projectedCents || 0 }))} /></article>
        <article className="finance-panel"><SectionHeading title="Despesas por categoria" detail={monthLabel} /><CategoryChart categories={summary.categoryTotals || []} /></article>
      </section>
      <article className="finance-panel finance-panel--table"><SectionHeading title="Resumo do mês" detail="Use o arquivo CSV para analisar os lançamentos fora do Fôlego." action={<Button icon={<DownloadOutlined />} onClick={exportCsv}>Exportar CSV</Button>} /><div className="finance-report-summary"><div><span>Receitas projetadas</span><strong>{amount(summary.income.projectedCents)}</strong></div><div><span>Despesas projetadas</span><strong>{amount(summary.expenses.projectedCents)}</strong></div><div><span>Sobra mensal</span><strong>{amount(summary.monthlyRemainderCents)}</strong></div><div><span>Saldo final projetado</span><strong>{amount(summary.endingBalanceCents)}</strong></div></div></article>
    </>
  );

  const renderSettings = () => (
    <>
      <article className="finance-panel finance-panel--table">
        <SectionHeading title="Categorias e orçamento mensal" detail="O orçamento diminui conforme os lançamentos da categoria entram." />
        {categories.filter((category) => !category.system).length ? <div className="finance-table-wrap"><table className="finance-table finance-table--categories"><thead><tr><th>Categoria</th><th>Orçamento mensal</th><th>Usado no mês</th><th>Disponível</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{categories.filter((category) => !category.system).map((category) => {
          const spent = (summary.categoryTotals || []).find((item) => item.categoryId === category.id)?.projectedCents || 0;
          const budget = category.budgetCents || 0;
          return <tr key={category.id}><td data-label="Categoria"><span className="finance-category-label"><i style={{ background: category.color || '#9bb9ad' }} />{category.name}</span></td><td data-label="Orçamento mensal"><InputNumber aria-label={`Orçamento de ${category.name}`} min={0} precision={2} prefix="R$" value={valueFromCents(budget)} onChange={(value) => updateState((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? { ...item, budgetCents: value === null ? null : centsFromInput(value) } : item) }))} /></td><td data-label="Usado no mês" className="finance-number">{amount(spent)}</td><td data-label="Disponível" className="finance-number">{budget ? amount(Math.max(0, budget - spent)) : '—'}</td><td data-label="Situação">{category.archived ? <Tag>Arquivada</Tag> : <Progress percent={budget ? Math.min(100, Math.round((spent / budget) * 100)) : 0} showInfo={false} size="small" />}</td><td data-label="Ações"><div className="finance-row-actions"><Button type="link" size="small" onClick={() => openDialog('edit-category', category)}>Editar</Button><Button type="link" size="small" onClick={() => { updateState((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? { ...item, archived: !item.archived } : item) })); messageApi.success(category.archived ? 'Categoria reativada' : 'Categoria arquivada'); }}>{category.archived ? 'Reativar' : 'Arquivar'}</Button></div></td></tr>;
        })}</tbody></table></div> : <EmptyRows>Cadastre uma categoria para começar.</EmptyRows>}
      </article>
      <article className="finance-panel finance-panel--privacy"><div className="privacy-icon"><BankOutlined /></div><div><h2>Dados sincronizados no Firestore</h2><p>Seus lançamentos são associados ao identificador anônimo deste navegador e sincronizados na nuvem. Para manter acesso à mesma conta, não limpe os dados do site antes de vincular um login.</p><Popconfirm title="Restaurar a demonstração?" description="Seus registros serão substituídos pelos dados fictícios e a mudança será sincronizada no Firestore." okText="Restaurar" cancelText="Cancelar" onConfirm={resetDemo}><Button icon={<ReloadOutlined />}>Restaurar dados de demonstração</Button></Popconfirm></div></article>
    </>
  );

  let content;
  if (route === '/') content = renderDashboard();
  else if (route === '/receitas') content = renderIncomes();
  else if (route === '/despesas') content = renderExpenses();
  else if (route === '/parcelamentos') content = renderInstallments();
  else if (route === '/planejamento') content = renderPlanning();
  else if (route === '/investimentos') content = renderInvestments();
  else if (route === '/contas') content = renderAccounts();
  else if (route === '/relatorios') content = renderReports();
  else content = renderSettings();

  const dialogTitle = {
    income: 'Nova receita', expense: 'Nova despesa', investment: 'Nova aplicação', installment: 'Novo parcelamento',
    account: 'Nova conta', card: 'Novo cartão', category: 'Nova categoria', 'edit-category': 'Editar categoria', transfer: 'Transferir entre contas',
    movement: dialog?.payload?.movementType === 'withdrawal' ? 'Registrar resgate' : 'Registrar aporte',
    'update-investment': `Atualizar ${dialog?.payload?.name || 'investimento'}`,
    settle: dialog?.payload?._type === 'income' ? 'Registrar recebimento' : 'Registrar pagamento', invoice: 'Conciliar fatura',
    'edit-entry': `Editar ${dialog?.payload?._type === 'income' ? 'receita' : 'despesa'}`,
  }[dialog?.kind] || '';

  const dialogFooter = <div className="finance-modal-footer"><Button onClick={closeDialog}>Cancelar</Button><Button type="primary" onClick={() => form.submit()}>{dialog?.kind === 'settle' ? 'Salvar confirmação' : dialog?.kind === 'invoice' ? 'Atualizar fatura' : dialog?.kind === 'edit-entry' ? 'Salvar alterações' : 'Salvar lançamento'}</Button></div>;

  return (
    <main className="finance-app">
      {contextHolder}
      <header className="finance-page-head">
        <div className="finance-page-copy"><p className="finance-page-date">{titleCase(dayjs().format('dddd, D [de] MMMM'))}</p><h1>{pageTitle}</h1><p>{pageDescription}</p></div>
        <div className="finance-page-actions">
          <div className="finance-month-control"><Button aria-label="Mês anterior" type="text" onClick={() => setMonth(parseMonth(month).subtract(1, 'month').format('YYYY-MM'))}>‹</Button><span>{monthLabel}</span><Button aria-label="Próximo mês" type="text" onClick={() => setMonth(parseMonth(month).add(1, 'month').format('YYYY-MM'))}>›</Button></div>
          {pageAction}
        </div>
      </header>
      <div className={`finance-sync-status is-${syncStatus}`} role="status" aria-live="polite">
        <i />
        <span>{syncStatus === 'saving' ? 'Sincronizando com o Firestore…' : syncStatus === 'error' ? 'Alterações ainda não sincronizadas' : 'Dados sincronizados com o Firestore'}</span>
        {syncStatus === 'error' && <Button size="small" type="link" onClick={retrySync}>Tentar novamente</Button>}
      </div>
      <div className="finance-current-period"><span><CalendarOutlined /> {monthLabel}</span><span>·</span><span>Valores em reais</span></div>
      {content}

      <Modal className="finance-modal" title={dialogTitle} open={Boolean(dialog)} onCancel={closeDialog} footer={dialogFooter} destroyOnClose>
        <Form form={form} layout="vertical" onFinish={handleSubmit} requiredMark={false}>
          {isTransactionDialog && <>
            <Form.Item name="description" label="Descrição" rules={[{ required: true, whitespace: true, message: 'Informe uma descrição' }]}><Input autoFocus placeholder={isIncomeDialog ? 'Ex.: salário' : 'Ex.: conta de luz'} maxLength={80} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="amount" label="Valor previsto" rules={[{ required: true, message: 'Informe o valor' }]}><InputNumber min={0.01} precision={2} prefix="R$" placeholder="0,00" style={{ width: '100%' }} /></Form.Item><Form.Item noStyle shouldUpdate={(previous, current) => previous.paymentMode !== current.paymentMode}>{({ getFieldValue }) => <Form.Item name="date" label={isExpenseDialog && getFieldValue('paymentMode') === 'card' ? 'Data da compra' : 'Vencimento'} rules={[{ required: true, message: 'Escolha uma data' }]}><DatePicker format="DD/MM/YYYY" disabled={dialog?.kind === 'edit-entry' && Boolean(dialog.payload.recurrenceSourceId || dialog.payload.recurrence?.frequency === 'monthly')} style={{ width: '100%' }} /></Form.Item>}</Form.Item></div>
            {dialog?.kind === 'edit-entry' && Boolean(dialog.payload.recurrenceSourceId || dialog.payload.recurrence?.frequency === 'monthly') && <Form.Item name="editScope" label="Aplicar alterações"><Radio.Group options={[{ label: 'Só esta ocorrência', value: 'one' }, { label: 'Desta ocorrência em diante', value: 'future' }]} /></Form.Item>}
            <Form.Item name="categoryId" label="Categoria" rules={[{ required: true, message: 'Escolha uma categoria' }]}><Select options={categoryOptions} placeholder="Selecione" /></Form.Item>
            {isExpenseDialog && <>
              <Form.Item name="paymentMode" label="Forma de pagamento"><Radio.Group disabled={dialog?.kind === 'edit-entry' && Boolean(dialog.payload.recurrenceSourceId || dialog.payload.recurrence?.frequency === 'monthly')} onChange={({ target }) => { if (target.value === 'card') form.setFieldValue('kind', 'one-time'); }} options={[{ label: 'Direto', value: 'direct' }, { label: 'Cartão de crédito', value: 'card' }]} /></Form.Item>
              <Form.Item noStyle shouldUpdate={(previous, current) => previous.paymentMode !== current.paymentMode}>{({ getFieldValue }) => getFieldValue('paymentMode') === 'card' ? <Form.Item name="cardId" label="Cartão" rules={[{ required: true, message: 'Escolha um cartão' }]}><Select options={cards.map((card) => ({ value: card.id, label: card.name }))} placeholder="Selecione o cartão" /></Form.Item> : <Form.Item name="accountId" label="Conta de origem"><Select allowClear options={accounts.map((account) => ({ value: account.id, label: account.name }))} placeholder="Usar conta principal" /></Form.Item>}</Form.Item>
              {dialog?.kind === 'expense' && <>
                <Form.Item noStyle shouldUpdate={(previous, current) => previous.paymentMode !== current.paymentMode}>{({ getFieldValue }) => <Form.Item name="kind" label="Tipo"><Select options={getFieldValue('paymentMode') === 'card' ? [{ value: 'one-time', label: 'Avulsa' }] : [{ value: 'one-time', label: 'Avulsa' }, { value: 'fixed', label: 'Recorrente fixa · todo mês' }, { value: 'variable', label: 'Recorrente variável · todo mês' }]} /></Form.Item>}</Form.Item>
                <Form.Item noStyle shouldUpdate={(previous, current) => previous.kind !== current.kind}>{({ getFieldValue }) => getFieldValue('kind') === 'variable' ? <Form.Item name="forecastMethod" label="Previsão dos próximos meses"><Select options={[{ value: 'manual', label: 'Valor informado' }, { value: 'previous-month', label: 'Valor do mês anterior' }, { value: 'average-three', label: 'Média dos últimos 3 meses' }, { value: 'average-six', label: 'Média dos últimos 6 meses' }]} /></Form.Item> : null}</Form.Item>
              </>}
            </>}
            {isIncomeDialog && dialog?.kind !== 'edit-entry' && <><Form.Item name="accountId" label="Conta de destino"><Select allowClear options={accounts.map((account) => ({ value: account.id, label: account.name }))} placeholder="Conta principal" /></Form.Item><Form.Item name="recurrence" label="Recorrência"><Select options={[{ value: 'none', label: 'Eventual' }, { value: 'monthly', label: 'Todo mês' }]} /></Form.Item></>}
          </>}

          {dialog?.kind === 'investment' && <>
            <Form.Item name="name" label="Nome do investimento" rules={[{ required: true, whitespace: true, message: 'Informe o investimento' }]}><Input placeholder="Ex.: CDB com liquidez diária" maxLength={80} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="institution" label="Instituição" rules={[{ required: true, whitespace: true, message: 'Informe a instituição' }]}><Input placeholder="Ex.: Nubank" /></Form.Item><Form.Item name="type" label="Tipo"><Select options={['CDB', 'LCI', 'LCA', 'Tesouro Direto', 'Ações', 'Fundos', 'Poupança', 'Outro'].map((type) => ({ value: type, label: type }))} /></Form.Item></div>
            <div className="finance-form-grid"><Form.Item name="amount" label="Valor aplicado" rules={[{ required: true, message: 'Informe o valor' }]}><InputNumber min={0.01} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item><Form.Item name="date" label="Data da aplicação"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item></div>
            <Form.Item name="accountId" label="Conta de origem" rules={[{ required: true, message: 'Escolha uma conta' }]}><Select options={accounts.map((account) => ({ value: account.id, label: `${account.name} · ${amount(account.balanceCents)}` }))} placeholder="Selecione a conta" /></Form.Item>
            <Form.Item name="liquidity" label="Liquidez"><Select options={['Diária', 'No vencimento', 'Carência', 'Não informada'].map((value) => ({ value, label: value }))} /></Form.Item>
          </>}

          {dialog?.kind === 'movement' && <>
            <div className="finance-modal-context"><span>{dialog.payload.investment.name}</span><strong>Saldo {amount(investmentBalance(dialog.payload.investment))}</strong></div>
            <Form.Item name="movementType" label="Movimentação"><Radio.Group options={[{ label: 'Aporte', value: 'contribution' }, { label: 'Resgate', value: 'withdrawal' }]} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="amount" label="Valor" rules={[{ required: true, message: 'Informe o valor' }]}><InputNumber min={0.01} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item><Form.Item name="date" label="Data"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item></div>
            <Form.Item name="accountId" label="Conta da movimentação" rules={[{ required: true, message: 'Escolha uma conta' }]}><Select options={accounts.map((account) => ({ value: account.id, label: `${account.name} · ${amount(account.balanceCents)}` }))} placeholder="Selecione a conta" /></Form.Item>
          </>}

          {dialog?.kind === 'update-investment' && <>
            <div className="finance-modal-context"><span>{dialog.payload.institution} · {dialog.payload.name}</span><strong>Saldo anterior {amount(investmentBalance(dialog.payload))}</strong></div>
            <div className="finance-form-grid"><Form.Item name="amount" label="Saldo atualizado" rules={[{ required: true, message: 'Informe o saldo' }]}><InputNumber min={0} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item><Form.Item name="date" label="Atualizado em"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item></div>
            <p className="finance-form-hint">A atualização de mercado altera o patrimônio investido sem movimentar uma conta.</p>
          </>}

          {dialog?.kind === 'installment' && <>
            <Form.Item name="description" label="Compra" rules={[{ required: true, whitespace: true, message: 'Informe uma descrição' }]}><Input placeholder="Ex.: computador" maxLength={80} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="total" label="Valor total" rules={[{ required: true, message: 'Informe o total' }]}><InputNumber min={0.01} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item><Form.Item name="count" label="Número de parcelas" rules={[{ required: true, message: 'Informe as parcelas' }]}><InputNumber min={2} max={60} precision={0} style={{ width: '100%' }} /></Form.Item></div>
            <div className="finance-form-grid"><Form.Item name="paidCount" label="Parcelas já pagas"><InputNumber min={0} max={60} precision={0} style={{ width: '100%' }} /></Form.Item><Form.Item name="date" label="Primeiro vencimento"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item></div>
            <Form.Item name="categoryId" label="Categoria" rules={[{ required: true, message: 'Escolha uma categoria' }]}><Select options={expenseCategories.map((item) => ({ value: item.id, label: item.name }))} placeholder="Selecione" /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="cardId" label="Cartão"><Select allowClear options={cards.map((card) => ({ value: card.id, label: card.name }))} placeholder="Sem cartão associado" /></Form.Item><Form.Item name="accountId" label="Conta de origem"><Select allowClear options={accounts.map((account) => ({ value: account.id, label: account.name }))} placeholder="Conta principal" /></Form.Item></div>
          </>}

          {dialog?.kind === 'account' && <>
            <Form.Item name="name" label="Nome da conta" rules={[{ required: true, whitespace: true, message: 'Informe um nome' }]}><Input placeholder="Ex.: Conta do dia a dia" maxLength={60} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="institution" label="Instituição" rules={[{ required: true, whitespace: true, message: 'Informe a instituição' }]}><Input placeholder="Ex.: Banco" maxLength={60} /></Form.Item><Form.Item name="type" label="Tipo"><Select options={['Conta corrente', 'Poupança', 'Carteira digital', 'Dinheiro físico', 'Investimento'].map((type) => ({ value: type, label: type }))} /></Form.Item></div>
            <div className="finance-form-grid"><Form.Item name="initialBalance" label="Saldo atual"><InputNumber min={0} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item><Form.Item name="date" label="Data de referência"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item></div>
          </>}

          {dialog?.kind === 'card' && <>
            <Form.Item name="name" label="Nome do cartão" rules={[{ required: true, whitespace: true, message: 'Informe um nome' }]}><Input placeholder="Ex.: Nubank Gold" maxLength={60} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="institution" label="Instituição" rules={[{ required: true, whitespace: true, message: 'Informe a instituição' }]}><Input placeholder="Ex.: Nubank" maxLength={60} /></Form.Item><Form.Item name="limit" label="Limite total" rules={[{ required: true, message: 'Informe o limite' }]}><InputNumber min={0.01} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item></div>
            <div className="finance-form-grid"><Form.Item name="closingDay" label="Dia de fechamento" rules={[{ required: true, message: 'Informe o fechamento' }]}><InputNumber min={1} max={31} precision={0} style={{ width: '100%' }} /></Form.Item><Form.Item name="dueDay" label="Dia de vencimento" rules={[{ required: true, message: 'Informe o vencimento' }]}><InputNumber min={1} max={31} precision={0} style={{ width: '100%' }} /></Form.Item></div>
          </>}

          {(dialog?.kind === 'category' || dialog?.kind === 'edit-category') && <>
            <Form.Item name="name" label="Nome da categoria" rules={[{ required: true, whitespace: true, message: 'Informe um nome' }]}><Input placeholder="Ex.: Gato, Casa, Lazer" maxLength={36} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="color" label="Cor"><Input type="color" style={{ width: '100%', height: 40, padding: 4 }} /></Form.Item><Form.Item name="budget" label="Orçamento mensal"><InputNumber min={0} precision={2} prefix="R$" placeholder="Opcional" style={{ width: '100%' }} /></Form.Item></div>
          </>}

          {dialog?.kind === 'transfer' && <>
            <Form.Item name="description" label="Descrição"><Input placeholder="Ex.: reserva mensal" maxLength={80} /></Form.Item>
            <Form.Item name="amount" label="Valor" rules={[{ required: true, message: 'Informe o valor' }]}><InputNumber min={0.01} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item>
            <div className="finance-form-grid"><Form.Item name="accountFromId" label="Conta de origem" rules={[{ required: true, message: 'Escolha uma conta' }]}><Select options={accounts.map((account) => ({ value: account.id, label: `${account.name} · ${amount(account.balanceCents)}` }))} /></Form.Item><Form.Item name="accountToId" label="Conta de destino" rules={[{ required: true, message: 'Escolha uma conta' }]}><Select options={accounts.map((account) => ({ value: account.id, label: account.name }))} /></Form.Item></div>
            <Form.Item name="date" label="Data"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item>
          </>}

          {dialog?.kind === 'settle' && <>
            <div className="finance-modal-context"><span>{dialog.payload.description}</span><strong>Previsto {amount(dialog.payload.expectedCents)}</strong></div>
            {dialog.payload._type === 'expense' && <Form.Item name="actualTotal" label="Valor real da conta" rules={[{ required: true, message: 'Informe o valor real' }]}><InputNumber min={0} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item>}
            <Form.Item name="amount" label={dialog.payload._type === 'income' ? 'Valor recebido agora' : 'Valor pago agora'} rules={[{ required: true, message: 'Informe o valor' }]}><InputNumber min={0} precision={2} prefix="R$" onChange={(value) => value > 0 && form.setFieldValue('zeroReceived', false)} style={{ width: '100%' }} /></Form.Item>
            {dialog.payload._type === 'income' && !dialog.payload.receivedCents && <Form.Item name="zeroReceived" valuePropName="checked"><Checkbox onChange={(event) => event.target.checked && form.setFieldValue('amount', 0)}>Confirmar recebimento integral de R$ 0,00</Checkbox></Form.Item>}
            <Form.Item name="accountId" label={dialog.payload._type === 'income' ? 'Conta de destino' : 'Conta de origem'} rules={[{ required: true, message: 'Escolha uma conta' }]}><Select options={accounts.map((account) => ({ value: account.id, label: account.name }))} placeholder="Selecione a conta" /></Form.Item>
            <Form.Item name="date" label={dialog.payload._type === 'income' ? 'Data do recebimento' : 'Data do pagamento'}><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item>
          </>}

          {dialog?.kind === 'invoice' && <>
            <div className="finance-modal-context"><span>{cards.find((card) => card.id === dialog.payload.cardId)?.name || 'Cartão'}</span><strong>Projeção {amount(dialog.payload.projectedCents)}</strong></div>
            <Form.Item name="actualTotal" label="Total real informado na fatura" rules={[{ required: true, message: 'Informe o total real' }]}><InputNumber min={0} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="paidNow" label="Valor pago agora"><InputNumber min={0} precision={2} prefix="R$" style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="accountId" label="Conta de origem"><Select options={accounts.map((account) => ({ value: account.id, label: account.name }))} placeholder="Selecione a conta" /></Form.Item>
            <Form.Item name="date" label="Data do pagamento"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item>
            <p className="finance-form-hint">Diferenças serão exibidas como ajuste, sem somar novamente os itens da fatura.</p>
          </>}
        </Form>
      </Modal>
    </main>
  );
}

export default FinanceApp;
