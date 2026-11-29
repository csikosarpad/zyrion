import { Graphics } from 'pixi.js'

export class Explosion {
  readonly view = new Graphics()
  private elapsed = 0
  private duration = 1
  active = false

  activate(x: number, y: number, radius: number, duration: number): void {
    this.view.clear().circle(0, 0, radius).fill(0xffbd69)
    this.view.position.set(x, y)
    this.view.scale.set(0.25)
    this.view.alpha = 1
    this.view.visible = true
    this.elapsed = 0
    this.duration = duration
    this.active = true
  }

  update(deltaTime: number): boolean {
    this.elapsed += deltaTime
    const progress = Math.min(this.elapsed / this.duration, 1)
    this.view.scale.set(0.25 + progress)
    this.view.alpha = 1 - progress
    return progress >= 1
  }

  reset(): void {
    this.active = false
    this.elapsed = 0
    this.view.visible = false
  }
}
