const SCROLL_SPEED = 7;
const INITIAL_DELAY = 2000;

export function startAutoScroll(dialog: HTMLElement, content: HTMLElement): () => void {
  let frame = 0;
  let previous: number | undefined;
  let elapsed = 0;
  let position = content.scrollTop;
  let expectedScrollTop = content.scrollTop;
  let stopped = false;

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    content.removeEventListener('wheel', stop);
    content.removeEventListener('pointerdown', stop);
    content.removeEventListener('scroll', onScroll);
    dialog.removeEventListener('keydown', onKeyDown);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) stop();
  };
  const onScroll = (): void => {
    if (content.scrollTop !== expectedScrollTop) stop();
  };
  const tick = (time: number): void => {
    if (previous !== undefined) {
      const delta = Math.min(time - previous, 100);
      elapsed += delta;
      if (elapsed > INITIAL_DELAY) {
        position += Math.min(delta, elapsed - INITIAL_DELAY) * SCROLL_SPEED / 1000;
        const maximum = content.scrollHeight - content.clientHeight;
        content.scrollTop = Math.min(position, maximum);
        expectedScrollTop = content.scrollTop;
        if (position >= maximum) { stop(); return; }
      }
    }
    previous = time;
    frame = requestAnimationFrame(tick);
  };

  content.addEventListener('wheel', stop, { passive: true });
  content.addEventListener('pointerdown', stop, { passive: true });
  content.addEventListener('scroll', onScroll, { passive: true });
  dialog.addEventListener('keydown', onKeyDown);
  frame = requestAnimationFrame(tick);
  return stop;
}
