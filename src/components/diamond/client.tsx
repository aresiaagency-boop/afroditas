"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

/* ── GlassModal ─────────────────────────────────────────────── */
export function GlassModal({
  open,
  onClose,
  title,
  children,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="ld-modal ld-plasma"
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (!dismissible) e.preventDefault();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (dismissible && e.target === ref.current) onClose();
      }}
    >
      <div className="relative max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-8">
        <h2 id={titleId} className="display text-3xl">
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </dialog>
  );
}

/* ── PlasmaToggle ───────────────────────────────────────────── */
export function PlasmaToggle({
  label,
  description,
  checked,
  onChange,
  name,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  name?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <span id={`${id}-l`} className="font-semibold">
          {label}
        </span>
        {description && (
          <p id={`${id}-d`} className="mt-0.5 text-sm text-[var(--ink-soft)]">
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled}
        className="ld-toggle"
        onClick={() => onChange(!checked)}
      />
      {name && <input type="hidden" name={name} value={checked ? "on" : "off"} />}
    </div>
  );
}

/* ── GlassNotification ──────────────────────────────────────── */
type Toast = { id: number; title: string; body?: string };
const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function useNotify() {
  return useContext(ToastCtx);
}

export function GlassNotificationProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback((t: Omit<Toast, "id">) => {
    setToast({ ...t, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastCtx.Provider value={notify}>
      {children}
      <div aria-live="polite" aria-atomic="true">
        {toast && (
          <div key={toast.id} className="ld-toast ld-plasma" role="status">
            <p className="font-semibold">{toast.title}</p>
            {toast.body && <p className="mt-0.5 text-sm text-[var(--ink-soft)]">{toast.body}</p>}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

/* ── FloatingDock ───────────────────────────────────────────── */
/** `label` es el rótulo corto que cabe en el dock; `ariaLabel`, el nombre completo para lectores de pantalla. */
export type DockItem = { href: string; label: string; ariaLabel?: string; icon: ReactNode; badge?: number };

export function FloatingDock({ items }: { items: DockItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="ld-dock ld-plasma" aria-label="Navegación principal">
      {items.map((it) => {
        const active = pathname === it.href || pathname.startsWith(`${it.href}/`);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} aria-label={it.ariaLabel ? (it.badge ? `${it.ariaLabel}, sin leer: ${it.badge}` : it.ariaLabel) : undefined}>
            <span className="relative">
              {it.icon}
              {!!it.badge && (
                <span className="data absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff2800] px-1 text-[0.6rem] font-bold text-white">
                  <span className="sr-only">Sin leer: </span>
                  {it.badge > 9 ? "9+" : it.badge}
                </span>
              )}
            </span>
            <span>{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
