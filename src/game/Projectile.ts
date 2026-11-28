import { Graphics } from 'pixi.js'

export class Projectile {
  readonly view = new Graphics()
  speed = 0
  active = false

  activate(x: number, y: number, speed: number, radius: number): void {
    this.view.clear().circle(0, 0, radius).fill(0x75e6ff)
    this.view.position.set(x, y)
    this.speed = speed
    this.active = true
    this.view.visible = true
  }

  update(deltaTime: number): void {
    this.view.y -= this.speed * deltaTime
  }

  reset(): void {
    this.active = false
    this.speed = 0
    this.view.visible = false
  }
}
