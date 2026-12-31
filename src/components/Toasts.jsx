export default function Toasts({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`toast toast-${t.kind || 'info'}`}
          onClick={() => onDismiss(t.id)}
          title="Dismiss"
        >
          <span className="toast-dot" />
          <span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
