import { useEffect, useRef, type ReactNode } from 'react';
import { startAutoScroll } from '@/autoScroll';

export function InfoDialog({ title, buttonLabel, closeLabel, disabled, children }: {
  title: string; buttonLabel: string; closeLabel: string; disabled: boolean; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stopScrolling = useRef<() => void>(() => {});
  useEffect(() => () => stopScrolling.current(), []);

  function open(): void {
    const panel = dialog.current;
    const body = content.current;
    if (!panel || !body) return;
    stopScrolling.current();
    body.scrollTop = 0;
    panel.showModal();
    body.focus();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stopScrolling.current = startAutoScroll(panel, body);
    }
  }

  return <>
    <button className="credits-button" disabled={disabled} onClick={open}>{buttonLabel}</button>
    <dialog className="info-dialog" ref={dialog} aria-label={title}
      onClose={event => { if (!event.currentTarget.open) stopScrolling.current(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          event.currentTarget.close();
        }
      }}>
      <header className="info-dialog-header">
        <h2>{title}</h2>
        <button className="info-dialog-close" aria-label={closeLabel} onClick={() => dialog.current?.close()}>×</button>
      </header>
      <div className="info-dialog-content" ref={content} tabIndex={0} role="region" aria-label={title}>
        {children}
      </div>
    </dialog>
  </>;
}
