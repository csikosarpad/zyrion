import { clamp, HEIGHT, WIDTH } from '@/game/rules';

export class Input {
  readonly keys = new Set<string>();
  pointer: { x: number; y: number } | null = null;
  pausePressed = false;
  bombPressed = false;
  readonly waveCommands: ('side' | 'next')[] = [];
  private canvas: HTMLCanvasElement;
  private abort = new AbortController();
  private pointerId: number | null = null;

  constructor(canvas: HTMLCanvasElement, enabled = true) {
    this.canvas = canvas;
    if (!enabled) return;
    const options = { signal: this.abort.signal };
    window.addEventListener('keydown', event => {
      if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea, dialog, [contenteditable="true"]')) return;
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyP', 'KeyT', 'KeyV', 'Escape'].includes(event.code)) return;
      event.preventDefault();
      if (!event.repeat && (event.code === 'KeyP' || event.code === 'Escape')) this.pausePressed = true;
      if (!event.repeat && event.code === 'Space') this.bombPressed = true;
      if (!event.repeat && (event.code === 'KeyT' || event.code === 'KeyV')) {
        this.waveCommands.push(event.code === 'KeyT' ? 'side' : 'next');
      }
      this.keys.add(event.code);
    }, options);
    window.addEventListener('keyup', event => this.keys.delete(event.code), options);
    window.addEventListener('blur', () => this.reset(), options);
    canvas.addEventListener('pointerdown', event => {
      if (this.pointerId !== null) return;
      this.pointerId = event.pointerId;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      this.updatePointer(event);
    }, options);
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId === this.pointerId) this.updatePointer(event);
    }, options);
    for (const name of ['lostpointercapture', 'pointerup', 'pointercancel'] as const) {
      canvas.addEventListener(name, event => {
        if (event.pointerId === this.pointerId) this.releasePointer();
      }, options);
    }
  }

  private updatePointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer = {
      x: clamp((event.clientX - rect.left) / rect.width * WIDTH, 30, WIDTH - 30),
      y: clamp((event.clientY - rect.top) / rect.height * HEIGHT, 130, HEIGHT - 65),
    };
  }

  private releasePointer(): void {
    this.keys.clear();
    this.pointer = null;
    this.pointerId = null;
  }

  reset(): void {
    this.releasePointer();
    this.pausePressed = false;
    this.bombPressed = false;
    this.waveCommands.length = 0;
  }

  destroy(): void {
    this.abort.abort();
    this.reset();
  }
}
