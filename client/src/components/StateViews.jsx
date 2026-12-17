export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center py-12 text-sm text-slate-500" role="status">
      <div className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      {message}
    </div>
  );
}

export function ErrorState({ message = 'Something went wrong', onRetry }) {
  return (
    <div
      className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
      role="alert"
    >
      <p className="font-medium">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded bg-rose-700 px-3 py-1 text-xs font-medium text-white hover:bg-rose-800"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
