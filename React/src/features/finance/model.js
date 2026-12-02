const STORAGE_KEY = 'financeiro-pessoal:state:v1';
const LEGACY_REVIEWED_KEY = 'financeiro-pessoal:cloud-migration-reviewed:v1';
const PENDING_SYNC_PREFIX = 'financeiro-pessoal:pending-sync:v1:';
let cachedPendingTabId = null;
const FINANCE_LIST_KEYS = [
  'accounts', 'categories', 'incomes', 'expenses', 'cards', 'invoices',
  'installments', 'investments', 'transfers', 'investmentMovements',
];
const CURRENCY = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const MONTH_LABEL = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const cents = (value) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isCancelled = (item) => item?.status === 'cancelled' || item?.status === 'canceled';
const monthOf = (date) => (typeof date === 'string' ? date.slice(0, 7) : '');
const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

function parseMonth(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey || '');
  if (!match) throw new Error(`Mês inválido: ${monthKey}. Use YYYY-MM.`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error(`Mês inválido: ${monthKey}.`);
  return { year, month };
}

function monthKeyForOffset(monthKey, offset) {
  const { year, month } = parseMonth(monthKey);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function addMonthsToDate(dateString, count) {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + count, 1));
  const adjustedDay = Math.min(day, daysInMonth(target.getUTCFullYear(), target.getUTCMonth() + 1));
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(adjustedDay).padStart(2, '0')}`;
}

function average(values) {
  const valid = (values || []).map(cents).filter((value) => value >= 0);
  if (!valid.length) return 0;
  return Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length);
}

function projectedIncomeCents(income) {
  if (!income || isCancelled(income)) return 0;
  if (income.status === 'received') return cents(income.receivedCents);
  if (income.status === 'partial') {
    const remaining = income.remainingExpectedCents ?? Math.max(0, cents(income.expectedCents) - cents(income.receivedCents));
    return cents(income.receivedCents) + cents(remaining);
  }
  return cents(income.expectedCents);
}

function expectedExpenseCents(expense) {
  return isCancelled(expense) ? 0 : cents(expense?.expectedCents);
}

function projectedExpenseCents(expense) {
  if (!expense || isCancelled(expense)) return 0;
  if (expense.actualCents !== null && expense.actualCents !== undefined) return Math.max(0, cents(expense.actualCents));
  if (expense.forecastCents !== null && expense.forecastCents !== undefined) return Math.max(0, cents(expense.forecastCents));
  return Math.max(0, cents(expense.expectedCents));
}

function isMonthlyRecurring(item) {
  return item?.recurrence?.frequency === 'monthly';
}

function occurrenceForMonth(item, dateField, monthKey, kind) {
  const baseDate = item.startDate || item[dateField];
  if (!baseDate || !isMonthlyRecurring(item)) return null;

  const baseMonth = monthOf(baseDate);
  if (monthKey < baseMonth) return null;
  const preservedOccurrence = item.occurrences?.[monthKey];
  const hasSettledOccurrence = kind === 'income'
    ? preservedOccurrence?.status === 'received' || cents(preservedOccurrence?.receivedCents) > 0
    : preservedOccurrence?.status === 'paid' || cents(preservedOccurrence?.paidCents) > 0;
  if (item.recurrence?.endDate && monthKey > monthOf(item.recurrence.endDate) && !hasSettledOccurrence) return null;

  const { year, month } = parseMonth(monthKey);
  const day = Math.min(Number(baseDate.slice(8, 10)), daysInMonth(year, month));
  const dueDate = `${monthKey}-${String(day).padStart(2, '0')}`;
  const baseOccurrence = monthKey === baseMonth;
  const result = { ...item, [dateField]: dueDate };

  if (!baseOccurrence) {
    result.id = `${item.id}:${monthKey}`;
    result.status = 'planned';
    if (kind === 'income') {
      result.receivedCents = 0;
      result.receivedDate = null;
      result.remainingExpectedCents = null;
    } else {
      result.actualCents = null;
      result.paidCents = 0;
      result.paymentDate = null;
      result.invoiceId = null;
      result.purchaseDate = dueDate;
      if (item.forecastMethod === 'previous-month') {
        result.forecastCents = cents(item.historyCents?.at(-1) ?? item.expectedCents);
      } else if (item.forecastMethod === 'average-three') {
        result.forecastCents = average(item.historyCents?.slice(-3)) || cents(item.expectedCents);
      } else if (item.forecastMethod === 'average-six') {
        result.forecastCents = average(item.historyCents?.slice(-6)) || cents(item.expectedCents);
      } else {
        result.forecastCents = cents(item.expectedCents);
      }
    }
  }

  return {
    ...result,
    ...(preservedOccurrence || {}),
    [dateField]: dueDate,
    ...(kind === 'income' ? { dueDate } : {}),
    id: baseOccurrence ? item.id : `${item.id}:${monthKey}`,
    recurrenceSourceId: item.id,
    occurrenceMonth: monthKey,
  };
}

function monthIncomeOccurrences(state, monthKey) {
  return (state.incomes || []).flatMap((income) => {
    if (isMonthlyRecurring(income)) {
      const occurrence = occurrenceForMonth(income, 'expectedDate', monthKey, 'income');
      return occurrence ? [occurrence] : [];
    }
    return monthOf(income.expectedDate) === monthKey ? [income] : [];
  });
}

function installmentValue(plan, index) {
  const total = Math.max(0, cents(plan.totalCents));
  const count = Math.max(1, Number(plan.totalInstallments) || 1);
  const quotient = Math.floor(total / count);
  const remainder = total % count;
  return quotient + (index <= remainder ? 1 : 0);
}

function monthInstallmentOccurrences(state, monthKey) {
  return (state.installments || []).flatMap((plan) => {
    if (plan.status === 'cancelled' || plan.status === 'canceled' || !plan.firstDueDate) return [];
    const baseMonth = monthOf(plan.firstDueDate);
    const monthDiff = (() => {
      const base = parseMonth(baseMonth);
      const target = parseMonth(monthKey);
      return (target.year - base.year) * 12 + target.month - base.month;
    })();
    const index = monthDiff + 1;
    const totalInstallments = Math.max(1, Number(plan.totalInstallments) || 1);
    const paidInstallments = Math.max(0, Number(plan.paidInstallments) || 0);
    if (monthDiff < 0 || index > totalInstallments || index <= paidInstallments) return [];

    const dueDate = addMonthsToDate(plan.firstDueDate, monthDiff);
    const amountCents = installmentValue(plan, index);
    const payment = plan.payments?.[index] || {};
    const actualCents = payment.actualCents ?? null;
    const dueCents = actualCents ?? amountCents;
    const paidCents = clamp(cents(payment.paidCents), 0, dueCents);
    return [{
      id: `${plan.id}:${index}`,
      description: `${plan.description} · parcela ${index}/${totalInstallments}`,
      categoryId: plan.categoryId || 'other',
      kind: 'installment',
      expectedCents: amountCents,
      actualCents,
      paidCents,
      dueDate,
      purchaseDate: dueDate,
      paymentMethod: plan.cardId ? 'card' : 'direct',
      cardId: plan.cardId || null,
      accountId: plan.accountId || null,
      installmentId: plan.id,
      installmentNumber: index,
      status: paidCents >= dueCents ? 'paid' : paidCents > 0 ? 'partial' : 'pending',
    }];
  });
}

function monthExpenseOccurrences(state, monthKey) {
  const ordinary = (state.expenses || []).flatMap((expense) => {
    if (isMonthlyRecurring(expense)) {
      const occurrence = occurrenceForMonth(expense, 'dueDate', monthKey, 'expense');
      return occurrence ? [occurrence] : [];
    }
    return monthOf(expense.dueDate) === monthKey ? [expense] : [];
  });
  const existingInstallments = new Set(ordinary
    .filter((expense) => expense.installmentId)
    .map((expense) => `${expense.installmentId}:${monthOf(expense.dueDate)}`));
  const generated = monthInstallmentOccurrences(state, monthKey)
    .filter((expense) => !existingInstallments.has(`${expense.installmentId}:${monthKey}`));
  return [...ordinary, ...generated];
}

function cardNameFor(state, cardId) {
  return state.cards?.find((card) => card.id === cardId)?.name || 'Cartão';
}

function invoiceForExpense(state, expense) {
  if (expense.invoiceId) {
    const byId = state.invoices?.find((invoice) => invoice.id === expense.invoiceId);
    if (byId) return byId;
  }
  return state.invoices?.find((invoice) => invoice.cardId === expense.cardId && invoice.dueDate === expense.dueDate);
}

function allocateProportionally(items, amount, weightOf) {
  const total = items.reduce((sum, item) => sum + Math.max(0, cents(weightOf(item))), 0);
  const target = clamp(cents(amount), 0, total);
  if (!target || !total) return items.map(() => 0);

  const portions = items.map((item, index) => {
    const numerator = target * Math.max(0, cents(weightOf(item)));
    return { index, value: Math.floor(numerator / total), remainder: numerator % total };
  });
  let left = target - portions.reduce((sum, item) => sum + item.value, 0);
  portions.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let index = 0; left > 0; index += 1, left -= 1) portions[index % portions.length].value += 1;
  portions.sort((a, b) => a.index - b.index);
  return portions.map((item) => item.value);
}

function buildInvoiceGroups(state, expenses, monthKey) {
  const groups = new Map();
  const cardExpenses = expenses.filter((expense) => expense.paymentMethod === 'card' && expense.cardId && !isCancelled(expense));

  cardExpenses.forEach((expense) => {
    const invoice = invoiceForExpense(state, expense);
    const key = invoice?.id || `${expense.cardId}:${expense.dueDate}`;
    if (!groups.has(key)) {
      groups.set(key, {
        invoice,
        cardId: expense.cardId,
        dueDate: invoice?.dueDate || expense.dueDate,
        items: [],
      });
    }
    groups.get(key).items.push(expense);
  });

  (state.invoices || []).filter((invoice) => monthOf(invoice.dueDate) === monthKey).forEach((invoice) => {
    if (!groups.has(invoice.id)) {
      groups.set(invoice.id, {
        invoice,
        cardId: invoice.cardId,
        dueDate: invoice.dueDate,
        items: [],
      });
    }
  });

  return [...groups.entries()].map(([key, group]) => {
    const { invoice, cardId, dueDate, items } = group;
    const expectedItems = items.reduce((sum, item) => sum + expectedExpenseCents(item), 0);
    const projectedItems = items.reduce((sum, item) => sum + projectedExpenseCents(item), 0);
    const reservationCents = items
      .filter((item) => item.isReservation)
      .reduce((sum, item) => sum + projectedExpenseCents(item), 0);
    const includedItemsCents = Math.max(0, projectedItems - reservationCents);
    const actualCents = invoice?.actualCents ?? null;
    const projectedCents = actualCents !== null
      ? Math.max(0, cents(actualCents) + reservationCents)
      : Math.max(projectedItems, cents(invoice?.projectedCents));
    const adjustmentCents = projectedCents - (actualCents !== null ? includedItemsCents : projectedItems);
    const rawPaid = invoice?.paidCents ?? (invoice?.status === 'paid' ? projectedCents : 0);
    const paidCents = clamp(cents(rawPaid), 0, projectedCents);
    const paymentAllocationItems = adjustmentCents > 0
      ? [...items, { paymentAdjustmentCents: adjustmentCents }]
      : items;
    const paymentAllocations = allocateProportionally(
      paymentAllocationItems,
      paidCents,
      (item) => item.paymentAdjustmentCents ?? projectedExpenseCents(item),
    );
    const adjustmentPaidCents = adjustmentCents > 0 ? (paymentAllocations[items.length] || 0) : 0;

    return {
      id: invoice?.id || key,
      cardId,
      cardName: cardNameFor(state, cardId),
      dueDate,
      competence: invoice?.competence || monthOf(dueDate),
      expectedCents: expectedItems || cents(invoice?.projectedCents),
      projectedCents,
      actualCents,
      adjustmentCents,
      adjustmentPaidCents,
      paidCents,
      pendingCents: Math.max(0, projectedCents - paidCents),
      status: paidCents >= projectedCents && projectedCents > 0 ? 'paid' : paidCents > 0 ? 'partial' : (invoice?.status || 'pending'),
      itemCount: items.length,
      items: items.map((item, index) => ({
        ...item,
        projectedCents: projectedExpenseCents(item),
        expectedCents: expectedExpenseCents(item),
        paidCents: paymentAllocations[index] || 0,
      })),
    };
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

function sumAccountBalances(state) {
  return (state.accounts || []).reduce((sum, account) => sum + cents(account.balanceCents), 0);
}

function getCategoryTotals(state, directExpenses, invoices) {
  const totals = new Map();
  const categories = state.categories || [];
  const getCategory = (categoryId) => categories.find((category) => category.id === categoryId)
    || { id: categoryId || 'other', name: 'Outros', color: '#84918e', budgetCents: null };
  const add = (categoryId, values) => {
    const category = getCategory(categoryId);
    const current = totals.get(category.id) || {
      categoryId: category.id,
      name: category.name,
      color: category.color,
      budgetCents: category.budgetCents ?? null,
      expectedCents: 0,
      projectedCents: 0,
      paidCents: 0,
    };
    current.expectedCents += cents(values.expectedCents);
    current.projectedCents += cents(values.projectedCents);
    current.paidCents += cents(values.paidCents);
    totals.set(category.id, current);
  };

  directExpenses.forEach((expense) => {
    add(expense.categoryId, {
      expectedCents: expectedExpenseCents(expense),
      projectedCents: expense.projectedCents,
      paidCents: expense.paidCents,
    });
  });

  invoices.forEach((invoice) => {
    invoice.items.forEach((item) => {
      add(item.categoryId, {
        expectedCents: item.expectedCents,
        projectedCents: item.projectedCents,
        paidCents: item.paidCents,
      });
    });
    if (invoice.adjustmentCents) {
      add('invoice-adjustment', {
        expectedCents: 0,
        projectedCents: invoice.adjustmentCents,
        paidCents: invoice.adjustmentPaidCents,
      });
    }
  });

  const visibleCategories = [
    ...categories.filter((category) => !category.system),
    ...categories.filter((category) => category.system && totals.has(category.id)),
  ];

  return visibleCategories
    .map((category) => totals.get(category.id) || {
      categoryId: category.id,
      name: category.name,
      color: category.color,
      budgetCents: category.budgetCents ?? null,
      expectedCents: 0,
      projectedCents: 0,
      paidCents: 0,
    })
    .filter((category) => category.expectedCents || category.projectedCents || category.budgetCents !== null)
    .map((category) => ({ ...category, pendingCents: Math.max(0, category.projectedCents - category.paidCents) }))
    .sort((a, b) => b.projectedCents - a.projectedCents);
}

function amountByKind(expenses, kind) {
  return expenses.reduce((sum, expense) => sum + (expense.kind === kind ? expense.projectedCents : 0), 0);
}

/** Read a prior local version once so it can be migrated to the signed-in Firebase user. */
export function readLegacyFinanceMigration() {
  try {
    if (globalThis.localStorage?.getItem(LEGACY_REVIEWED_KEY) === '1') {
      return { exists: false, valid: false, state: null };
    }
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!stored) return { exists: false, valid: false, state: null };
    const parsed = JSON.parse(stored);
    const valid = parsed?.schemaVersion === 1
      && Array.isArray(parsed.accounts)
      && Array.isArray(parsed.expenses)
      && FINANCE_LIST_KEYS.every((key) => parsed[key] === undefined || (
        Array.isArray(parsed[key]) && parsed[key].every((record) => record && record.id !== undefined && record.id !== null)
      ));
    return { exists: true, valid, state: valid ? parsed : null };
  } catch {
    return { exists: false, valid: false, state: null };
  }
}

/** Remove the old local copy only after the cloud migration has committed. */
export function clearLegacyFinanceState() {
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
    globalThis.localStorage?.setItem(LEGACY_REVIEWED_KEY, '1');
  } catch {
    // The cloud copy is already committed; an unavailable old local key is harmless.
  }
}

export function markLegacyFinanceMigrationReviewed() {
  try {
    globalThis.localStorage?.setItem(LEGACY_REVIEWED_KEY, '1');
  } catch {
    // The current Firebase UID still prevents a duplicate migration in normal use.
  }
}

/** Keep an old local copy as a backup when an existing cloud profile takes precedence. */
export function preserveLegacyFinanceState(uid) {
  let saved = false;
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (stored) {
      globalThis.localStorage?.setItem(`${STORAGE_KEY}:backup:${uid}`, stored);
      globalThis.localStorage?.removeItem(STORAGE_KEY);
      saved = true;
    }
  } catch {
    // Keep the original key if creating the UID-scoped backup is unavailable.
  }
  try {
    globalThis.localStorage?.setItem(LEGACY_REVIEWED_KEY, '1');
  } catch {
    // The old key remains a backup even when the marker cannot be written.
  }
  return saved;
}

function pendingSyncPrefix(uid) {
  return `${PENDING_SYNC_PREFIX}${uid}:`;
}

function legacyPendingSyncKey(uid) {
  return `${PENDING_SYNC_PREFIX}${uid}`;
}

function pendingTabId() {
  if (cachedPendingTabId) return cachedPendingTabId;
  const random = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 12);
  cachedPendingTabId = `${Date.now().toString(36)}-${random}`;
  return cachedPendingTabId;
}

function readPendingEntry(storage, key) {
  try {
    const stored = storage.getItem(key);
    const pending = stored ? JSON.parse(stored) : null;
    if (pending?.baseState && pending?.nextState && pending?.revision) return { ...pending, key };
  } catch {
    // A corrupt or unavailable outbox does not block the cloud copy from loading.
  }
  return null;
}

/** Load durable per-tab outboxes after an interrupted or failed cloud write. */
export function loadPendingFinanceStates(uid) {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return [];
    const prefix = pendingSyncPrefix(uid);
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key === legacyPendingSyncKey(uid) || key?.startsWith(prefix)) keys.push(key);
    }
    return keys
      .map((key) => readPendingEntry(storage, key))
      .filter(Boolean)
      .sort((first, second) => first.revision.localeCompare(second.revision));
  } catch {
    return [];
  }
}

/** Backwards-compatible convenience accessor for screens that need a pending check. */
export function loadPendingFinanceState(uid) {
  return loadPendingFinanceStates(uid)[0] || null;
}

/** Save this tab's outbox without racing writes from other tabs. */
export async function savePendingFinanceState(uid, baseState, nextState, mergeNextState) {
  let storage;
  try {
    storage = globalThis.localStorage;
    if (!storage) return null;
  } catch {
    return null;
  }

  const key = `${pendingSyncPrefix(uid)}${pendingTabId()}`;
  const write = () => {
    try {
      const existing = readPendingEntry(storage, key);
      const revision = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
      const pending = {
        revision,
        baseState: existing?.baseState || baseState,
        nextState: existing && mergeNextState ? mergeNextState(existing.nextState) : nextState,
      };
      storage.setItem(key, JSON.stringify(pending));
      return { ...pending, key };
    } catch {
      return null;
    }
  };

  try {
    const locks = globalThis.navigator?.locks;
    if (locks?.request) {
      return await locks.request(`folego-finance-outbox:${uid}`, { mode: 'exclusive' }, write);
    }
  } catch {
    return null;
  }
  return write();
}

/** Clear only the exact outbox revisions included in a successful cloud write. */
export async function clearPendingFinanceState(uid, revisions) {
  const revisionSet = new Set(Array.isArray(revisions) ? revisions : [revisions]);
  if (!revisionSet.size) return;
  let storage;
  try {
    storage = globalThis.localStorage;
    if (!storage) return;
  } catch {
    return;
  }

  const remove = () => {
    try {
      loadPendingFinanceStates(uid).forEach((current) => {
        if (revisionSet.has(current.revision)) storage.removeItem(current.key);
      });
    } catch {
      // A stale pending key can be safely retried on the next app load.
    }
  };

  try {
    const locks = globalThis.navigator?.locks;
    if (locks?.request) {
      await locks.request(`folego-finance-outbox:${uid}`, { mode: 'exclusive' }, remove);
      return;
    }
  } catch {
    return;
  }
  remove();
}

/** Format an integer number of cents as a Brazilian Real amount. */
export function formatBRL(valueCents) {
  return CURRENCY.format(cents(valueCents) / 100);
}

/** Create an id for a new locally stored record. */
export function makeId(prefix = 'item') {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  return `${prefix}-${random}`;
}

/**
 * Summarize one month by due date. Card purchases stay as categorized line items;
 * only each invoice total is counted in cash flow. Invoice payments never become
 * category expenses a second time. All returned money fields are integer cents.
 */
export function computeMonthSummary(state, monthKey) {
  parseMonth(monthKey);
  const incomes = monthIncomeOccurrences(state, monthKey);
  const expenses = monthExpenseOccurrences(state, monthKey).filter((expense) => !isCancelled(expense));
  const directExpenses = expenses
    .filter((expense) => expense.paymentMethod !== 'card')
    .map((expense) => {
      const projectedCents = projectedExpenseCents(expense);
      const paidCents = clamp(cents(expense.paidCents ?? (expense.status === 'paid' ? projectedCents : 0)), 0, projectedCents);
      return { ...expense, expectedCents: expectedExpenseCents(expense), projectedCents, paidCents, pendingCents: Math.max(0, projectedCents - paidCents) };
    });
  const invoices = buildInvoiceGroups(state, expenses, monthKey);

  const incomeExpectedCents = incomes.reduce((sum, income) => sum + (isCancelled(income) ? 0 : cents(income.expectedCents)), 0);
  const incomeReceivedCents = incomes.reduce((sum, income) => sum + (isCancelled(income) ? 0 : cents(income.receivedCents)), 0);
  const incomeProjectedCents = incomes.reduce((sum, income) => sum + projectedIncomeCents(income), 0);
  const directExpectedCents = directExpenses.reduce((sum, expense) => sum + expense.expectedCents, 0);
  const directProjectedCents = directExpenses.reduce((sum, expense) => sum + expense.projectedCents, 0);
  const invoiceExpectedCents = invoices.reduce((sum, invoice) => sum + invoice.expectedCents, 0);
  const invoiceProjectedCents = invoices.reduce((sum, invoice) => sum + invoice.projectedCents, 0);
  const directPaidCents = directExpenses.reduce((sum, expense) => sum + expense.paidCents, 0);
  const invoicePaidCents = invoices.reduce((sum, invoice) => sum + invoice.paidCents, 0);
  const expensesExpectedCents = directExpectedCents + invoiceExpectedCents;
  const expensesProjectedCents = directProjectedCents + invoiceProjectedCents;
  const expensesPaidCents = directPaidCents + invoicePaidCents;
  const asOfDate = state.asOfDate || '2026-11-18';
  const currentBalanceCents = sumAccountBalances(state);
  const isCurrentOrFuture = monthKey >= monthOf(asOfDate);
  const futureIncomeCents = isCurrentOrFuture
    ? incomes.reduce((sum, income) => {
      return sum + Math.max(0, projectedIncomeCents(income) - cents(income.receivedCents));
    }, 0)
    : 0;
  const futureDirectCents = isCurrentOrFuture
    ? directExpenses.reduce((sum, expense) => sum + expense.pendingCents, 0)
    : 0;
  const futureInvoicesCents = isCurrentOrFuture
    ? invoices.reduce((sum, invoice) => sum + invoice.pendingCents, 0)
    : 0;
  const monthlyRemainderCents = incomeProjectedCents - expensesProjectedCents;
  const kindExpenses = [...directExpenses, ...invoices.flatMap((invoice) => invoice.items)];
  const categories = getCategoryTotals(state, directExpenses, invoices);
  const label = MONTH_LABEL.format(new Date(`${monthKey}-01T00:00:00Z`));

  return {
    monthKey,
    monthLabel: label.charAt(0).toLocaleUpperCase('pt-BR') + label.slice(1),
    income: {
      expectedCents: incomeExpectedCents,
      projectedCents: incomeProjectedCents,
      receivedCents: incomeReceivedCents,
      pendingCents: Math.max(0, incomeProjectedCents - incomeReceivedCents),
      items: incomes,
    },
    expenses: {
      expectedCents: expensesExpectedCents,
      projectedCents: expensesProjectedCents,
      paidCents: expensesPaidCents,
      pendingCents: Math.max(0, expensesProjectedCents - expensesPaidCents),
      directCents: directProjectedCents,
      invoiceCents: invoiceProjectedCents,
      directExpectedCents,
      invoiceExpectedCents,
      directPaidCents,
      invoicePaidCents,
      fixedCents: amountByKind(kindExpenses, 'fixed'),
      variableCents: amountByKind(kindExpenses, 'variable'),
      installmentCents: amountByKind(kindExpenses, 'installment'),
      oneTimeCents: amountByKind(kindExpenses, 'one-time'),
    },
    directExpenses,
    invoices,
    categoryTotals: categories,
    monthlyRemainderCents,
    currentBalanceCents,
    futureIncomeCents,
    futureExpensesCents: futureDirectCents + futureInvoicesCents,
    endingBalanceCents: currentBalanceCents + futureIncomeCents - futureDirectCents - futureInvoicesCents,
  };
}

/**
 * Return monthly summaries for a planning horizon. The ending balance is
 * cumulative from the account balances on asOfDate and counts only unsettled
 * cash flows after that date, so already received or paid amounts are not added
 * to the bank balance again.
 */
export function forecast(state, startMonth = monthOf(state.asOfDate || '2026-11-18'), count = 12) {
  const asOfMonth = monthOf(state.asOfDate || '2026-11-18');
  const firstMonth = monthOf(`${startMonth}-01`);
  const monthsToBuild = Math.max(0, Number(count) || 0);
  const firstOffset = Math.max(0, (parseMonth(firstMonth).year - parseMonth(asOfMonth).year) * 12 + parseMonth(firstMonth).month - parseMonth(asOfMonth).month);
  let runningBalanceCents = sumAccountBalances(state);
  const output = [];

  for (let offset = 0; offset < firstOffset + monthsToBuild; offset += 1) {
    const monthKey = monthKeyForOffset(asOfMonth, offset);
    const summary = computeMonthSummary(state, monthKey);
    runningBalanceCents += summary.futureIncomeCents - summary.futureExpensesCents;
    if (offset >= firstOffset) {
      output.push({ ...summary, endingBalanceCents: runningBalanceCents });
    }
  }

  return output;
}

// Alias useful in UIs that label the helper as a 12-month forecast operation.
export const computeForecast = forecast;
