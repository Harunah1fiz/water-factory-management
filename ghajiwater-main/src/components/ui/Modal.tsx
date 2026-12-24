import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  User,
  X,
  XCircle,
} from "lucide-react";
import { ToastMessage } from "../../context/FactoryContext";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  busy?: boolean;
  role?: "dialog" | "alertdialog";
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-2xl",
  children,
  footer,
  busy = false,
  role = "dialog",
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const originalOverflow = document.documentElement.style.overflow;
    node.showModal();
    document.documentElement.style.overflow = "hidden";
    const initial =
      node.querySelector<HTMLElement>("[data-dialog-initial]") ??
      node.querySelector<HTMLElement>("h2");
    initial?.focus({ preventScroll: true });
    return () => {
      node.close();
      document.documentElement.style.overflow = originalOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <dialog
      ref={dialog}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitle ? titleId + "-description" : undefined}
      aria-busy={busy}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (!busy) onClose();
          return;
        }
        if (e.key !== "Tab") return;
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,a[href],[tabindex="0"]',
          ),
        ).filter(
          (el) =>
            el.getClientRects().length &&
            el.tabIndex >= 0 &&
            !el.matches(":disabled"),
        );
        const target = document.activeElement as HTMLElement;
        if (
          !items.length ||
          (e.shiftKey && (target === items[0] || !items.includes(target))) ||
          (!e.shiftKey && target === items.at(-1))
        ) {
          e.preventDefault();
          (e.shiftKey ? items.at(-1) : items[0])?.focus();
        }
      }}
      className={`fixed inset-0 m-auto w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] ${maxWidthClass} max-h-[calc(100%-1rem)] overflow-hidden rounded-2xl bg-white border border-sky-900/15 shadow-2xl text-slate-900 backdrop:bg-slate-950/40 backdrop:backdrop-blur-xs open:flex open:flex-col`}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-200 bg-gradient-to-r from-sky-50/70 to-white">
        <div className="min-w-0">
          <h2
            id={titleId}
            tabIndex={-1}
            className="text-xl leading-snug font-semibold"
          >
            {title}
          </h2>
          {subtitle && (
            <p
              id={titleId + "-description"}
              className="text-base text-slate-700 mt-1"
            >
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label="Close dialog"
          className="shrink-0 grid place-items-center size-11 rounded-lg text-slate-600 hover:bg-slate-100"
        >
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
        {children}
      </div>
      {footer && (
        <footer className="shrink-0 flex flex-wrap justify-end gap-2 px-4 sm:px-6 py-3 border-t border-slate-200 bg-white">
          {footer}
        </footer>
      )}
    </dialog>,
    document.body,
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | boolean | Promise<void | boolean>;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: "primary" | "danger";
  children?: React.ReactNode;
  confirmDisabled?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm Action",
  variant = "primary",
  children,
  confirmDisabled = false,
}) => {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    if (open) setError("");
  }, [open]);
  if (!open) return null;
  const submit = async () => {
    if (pending.current || confirmDisabled) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if ((await onConfirm()) !== false) onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The action failed. Please try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      busy={busy}
      role="alertdialog"
      title={title}
      onClose={onClose}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            data-dialog-initial
            disabled={busy}
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl font-medium bg-slate-100 text-slate-800 hover:bg-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || confirmDisabled}
            onClick={submit}
            className={`min-h-11 px-4 rounded-xl font-semibold text-white disabled:opacity-60 ${variant === "danger" ? "bg-red-700 hover:bg-red-800" : "bg-sky-700 hover:bg-sky-800"}`}
          >
            {busy ? "Processing…" : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-base leading-relaxed text-slate-800">{description}</p>
      {children}
      {error && (
        <p role="alert" className="mt-3 text-red-800">
          {error}
        </p>
      )}
    </Modal>
  );
};

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => {
        const Icon =
          t.type === "success"
            ? CheckCircle2
            : t.type === "error"
              ? XCircle
              : t.type === "warning"
                ? AlertTriangle
                : Info;
        const iconTone =
          t.type === "success"
            ? "text-teal-600"
            : t.type === "error"
              ? "text-red-600"
              : t.type === "warning"
                ? "text-amber-600"
                : "text-sky-600";

        return (
          <div
            role={t.type === "error" ? "alert" : "status"}
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl bg-white/96 backdrop-blur-md border border-slate-200/90 shadow-lg"
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconTone}`} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">{t.title}</p>
              {t.description && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const UserAvatar: React.FC<{
  name: string;
  avatarUrl?: string;
  sizeClass?: string;
}> = ({ name, avatarUrl, sizeClass = "w-9 h-9" }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = name
    .split(" ")
    .filter((p) => !p.endsWith("."))
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-white shadow-xs shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-gradient-to-br from-sky-600 to-cyan-600 text-white flex items-center justify-center text-xs font-semibold border border-white shadow-xs shrink-0`}
      aria-label={name}
    >
      {initials || <User className="w-4 h-4" />}
    </div>
  );
};
