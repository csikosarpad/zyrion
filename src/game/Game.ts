import { Application, Graphics } from 'pixi.js'
import type { Ticker } from 'pixi.js'
import type { EnemyDefinition } from '../types/enemy'
import type { GameState } from '../types/game-state'
import type { WeaponDefinition } from '../types/weapon'
import { Explosion } from './Explosion'
import { ObjectPool } from './ObjectPool'
import { Projectile } from './Projectile'

const WIDTH = 800
const HEIGHT = 450
const WEAPON: WeaponDefinition = {
  cooldown: 30,
  projectileSpeed: 6,
  projectileRadius: 4,
}
const ENEMY: EnemyDefinition = { radius: 25, speed: 1.2, health: 1 }

export class Game {
  private readonly app = new Application()
  private readonly projectiles = new ObjectPool(
    () => new Projectile(),
    (projectile) => projectile.reset(),
    24,
  )
  private readonly explosions = new ObjectPool(
    () => new Explosion(),
    (explosion) => explosion.reset(),
    8,
  )
  private readonly activeProjectiles: Projectile[] = []
  private readonly activeExplosions: Explosion[] = []
  private readonly state: GameState = {
    phase: 'loading',
    elapsedFrames: 0,
    score: 0,
  }
  private player!: Graphics
  private enemy!: Graphics
  private enemyHealth = ENEMY.health
  private enemyDirection = 1
  private cooldown = 0
  private mounted = false

  async mount(host: HTMLElement): Promise<void> {
    await this.app.init({
      width: WIDTH,
      height: HEIGHT,
      backgroundColor: 0x101522,
      antialias: true,
    })
    if (this.state.phase === 'stopped') {
      this.app.destroy(true)
      return
    }

    host.appendChild(this.app.canvas)
    this.player = new Graphics()
      .moveTo(0, -18)
      .lineTo(14, 14)
      .lineTo(0, 8)
      .lineTo(-14, 14)
      .closePath()
      .fill(0x75e6ff)
    this.player.position.set(WIDTH / 2, HEIGHT - 40)
    this.enemy = new Graphics().circle(0, 0, ENEMY.radius).fill(0xf27676)
    this.enemy.position.set(WIDTH / 2, 100)
    this.app.stage.addChild(this.player, this.enemy)
    this.state.phase = 'running'
    this.mounted = true
    this.app.ticker.add(this.update)
  }

  destroy(): void {
    this.state.phase = 'stopped'
    if (!this.mounted) return
    this.app.ticker.remove(this.update)
    this.app.destroy({ removeView: true }, { children: true })
    this.mounted = false
  }

  private readonly update = (ticker: Ticker): void => {
    const deltaTime = ticker.deltaTime
    this.state.elapsedFrames += deltaTime
    this.cooldown -= deltaTime
    this.enemy.x += this.enemyDirection * ENEMY.speed * deltaTime
    if (this.enemy.x < ENEMY.radius || this.enemy.x > WIDTH - ENEMY.radius) {
      this.enemyDirection *= -1
      this.enemy.x = Math.max(ENEMY.radius, Math.min(WIDTH - ENEMY.radius, this.enemy.x))
    }
    if (this.cooldown <= 0) this.fire()

    for (let index = this.activeProjectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.activeProjectiles[index]
      projectile.update(deltaTime)
      if (this.hitEnemy(projectile)) {
        this.explode(this.enemy.x, this.enemy.y)
        this.enemyHealth -= 1
        if (this.enemyHealth <= 0) {
          this.state.score += 1
          this.enemyHealth = ENEMY.health
        }
        this.projectiles.release(projectile)
        this.activeProjectiles.splice(index, 1)
      } else if (projectile.view.y < -WEAPON.projectileRadius) {
        this.projectiles.release(projectile)
        this.activeProjectiles.splice(index, 1)
      }
    }

    for (let index = this.activeExplosions.length - 1; index >= 0; index -= 1) {
      const explosion = this.activeExplosions[index]
      if (explosion.update(deltaTime)) {
        this.explosions.release(explosion)
        this.activeExplosions.splice(index, 1)
      }
    }
  }

  private fire(): void {
    const projectile = this.projectiles.acquire()
    projectile.activate(
      this.player.x,
      this.player.y - 20,
      WEAPON.projectileSpeed,
      WEAPON.projectileRadius,
    )
    this.app.stage.addChild(projectile.view)
    this.activeProjectiles.push(projectile)
    this.cooldown = WEAPON.cooldown
  }

  private hitEnemy(projectile: Projectile): boolean {
    const dx = projectile.view.x - this.enemy.x
    const dy = projectile.view.y - this.enemy.y
    return Math.hypot(dx, dy) <= ENEMY.radius + WEAPON.projectileRadius
  }

  private explode(x: number, y: number): void {
    const explosion = this.explosions.acquire()
    explosion.activate(x, y, ENEMY.radius, 18)
    this.app.stage.addChild(explosion.view)
    this.activeExplosions.push(explosion)
  }
}
