export const MONTHLY_DUES_BY_TIER = Object.freeze({
  independent: 60,
  owner_operator: 120,
  fleet: 450
});

export function duesPeriodAt(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function buildMonthlyDuesInvoice(
  memberId,
  member,
  period,
  createdAt,
  dueDate = `${period}-28`
) {
  const amount = Object.hasOwn(MONTHLY_DUES_BY_TIER, member.tier)
    ? MONTHLY_DUES_BY_TIER[member.tier]
    : null;
  if (!amount) throw new Error(`Unknown dues tier "${member.tier}" for member ${memberId}.`);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    throw new Error(`Invalid dues period "${period}".`);
  }

  const periodKey = period.replace('-', '');
  const memberReference = String(member.memberNumber || memberId).toUpperCase();
  return {
    id: `monthly-${period}-${memberId}`,
    reference: `DUE-${periodKey}-${memberReference}`,
    memberId,
    memberName: member.name || 'Member',
    period,
    amount,
    dueDate,
    status: 'due',
    paidAt: '',
    method: '',
    note: 'Automatically generated monthly dues invoice.',
    createdAt
  };
}
