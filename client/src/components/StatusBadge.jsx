const STYLES = {
  open: 'bg-sky-100 text-sky-800',
  winner_selected: 'bg-amber-100 text-amber-800',
  paid_out: 'bg-indigo-100 text-indigo-800',
  closed: 'bg-slate-200 text-slate-700',
  pending: 'bg-amber-100 text-amber-800',
  submitted: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
  covered: 'bg-purple-100 text-purple-800',
  accepted: 'bg-emerald-100 text-emerald-800',
  revoked: 'bg-rose-100 text-rose-800',
  active: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-slate-200 text-slate-700',
};

export function StatusBadge({ status }) {
  const cls = STYLES[status] || 'bg-slate-100 text-slate-700';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${cls}`}
    >
      {String(status || '').replace(/_/g, ' ')}
    </span>
  );
}
