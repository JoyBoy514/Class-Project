const STATUS_STYLES = {
  "Pending Acceptance": "bg-amber-100 text-amber-800 border-amber-300",
  Active: "bg-emerald-100 text-emerald-800 border-emerald-300",
  active: "bg-emerald-100 text-emerald-800 border-emerald-300",
  Rejected: "bg-rose-100 text-rose-800 border-rose-300",
  Completed: "bg-blue-100 text-blue-800 border-blue-300",
  completed: "bg-emerald-100 text-emerald-700 border-emerald-300",
  Overdue: "bg-rose-100 text-rose-700 border-rose-300",
  Available: "bg-cyan-100 text-cyan-800 border-cyan-300",
  pending: "bg-slate-100 text-slate-700 border-slate-300",
  "in-progress": "bg-blue-100 text-blue-700 border-blue-300",
  inactive: "bg-slate-100 text-slate-600 border-slate-300",
  archived: "bg-slate-200 text-slate-600 border-slate-300",
};

const PRIORITY_STYLES = {
  low: "bg-cyan-100 text-cyan-800 border-cyan-300",
  medium: "bg-amber-100 text-amber-800 border-amber-300",
  high: "bg-rose-100 text-rose-700 border-rose-300",
};

export function StatusBadge({ status, className = "" }) {
  if (!status) return null;
  const style =
    STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-300";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${style} ${className}`}
    >
      {status}
    </span>
  );
}

export function PriorityBadge({ priority, className = "" }) {
  if (!priority) return null;
  const style =
    PRIORITY_STYLES[priority] || "bg-slate-100 text-slate-700 border-slate-300";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${style} ${className}`}
    >
      {priority} priority
    </span>
  );
}
