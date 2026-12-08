import { useEffect, useState } from 'react';

/** A short message at the bottom, with an optional Undo, gone after 8 seconds (Schedule's moves, the builder's deletes). */
export interface ToastData { text: string; undo?: () => void }

export function useToast(ms = 8000): [ToastData | null, (t: ToastData | null) => void] {
  const [toast, setToast] = useState<ToastData | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), ms); return () => clearTimeout(t); }, [toast, ms]);
  return [toast, setToast];
}

export function Toast({ toast, onDone }: { toast: ToastData | null; onDone: () => void }) {
  if (!toast) return null;
  return (
    <div className="toast" role="status" data-testid="toast">
      <span>{toast.text}</span>
      {toast.undo && <button className="btn small" onClick={() => { onDone(); toast.undo!(); }} data-testid="undo">Undo</button>}
    </div>
  );
}
