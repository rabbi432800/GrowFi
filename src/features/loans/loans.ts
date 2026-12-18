export type LoanDirection = 'lent' | 'borrowed';

interface Payment {
  amount: number;
  date: string;
}

export interface Loan extends Payment {
  id: number;
  direction: LoanDirection;
  person: string;
  payments: Payment[];
}

export function todayAsDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function validatePayment({ amount, date }: Payment) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter an amount greater than zero.');

  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('Enter a valid date in YYYY-MM-DD format.');
  }
  if (date > todayAsDate()) throw new Error('Enter today’s date or an earlier date.');
}

export function amountOutstanding(loan: Loan) {
  return loan.amount - loan.payments.reduce((total, payment) => total + payment.amount, 0);
}

export function summarizeLoans(loans: Loan[]) {
  return loans.reduce((totals, loan) => {
    const key = loan.direction === 'lent' ? 'receivable' : 'payable';
    totals[key] += amountOutstanding(loan);
    return totals;
  }, { receivable: 0, payable: 0 });
}

export function addLoan(loans: Loan[], details: Omit<Loan, 'id' | 'payments'>): Loan[] {
  validatePayment(details);
  const person = details.person.trim();
  if (!person) throw new Error('Enter the person’s name.');

  const id = (loans[0]?.id ?? 0) + 1;
  return [{ ...details, person, id, payments: [] }, ...loans];
}

export function addLoanPayment(loans: Loan[], id: number, payment: Payment): Loan[] {
  validatePayment(payment);
  const loan = loans.find((item) => item.id === id);
  if (!loan) throw new Error('This loan could not be found.');
  if (payment.date < loan.date) throw new Error('The repayment date cannot be earlier than the loan date.');
  if (payment.amount > amountOutstanding(loan)) throw new Error('Enter an amount within the remaining balance.');

  const payments = [payment, ...loan.payments].sort((a, b) => b.date.localeCompare(a.date));
  return loans.map((item) => item === loan ? { ...loan, payments } : item);
}
