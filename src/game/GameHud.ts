import type { DefenseState, GameHudState } from '../types/game-state';
import { format, levelName, text, type Language } from '../i18n';
import { clamp } from './rules';
import './hud.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

class DefenseBars {
  readonly element = document.createElement('div');
  private rows = (['shield', 'hull'] as const).map(key => {
    const row = document.createElement('div');
    const label = document.createElement('span');
    const track = document.createElement('div');
    const fill = document.createElement('div');
    row.className = `hud-defense hud-defense--${key}`;
    label.className = 'hud-defense-label';
    track.className = 'hud-defense-track';
    fill.className = 'hud-defense-fill';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.append(fill);
    row.append(label, track);
    this.element.append(row);
    return { key, label, track, fill };
  });

  constructor(className: string) {
    this.element.className = className;
  }

  update(state: DefenseState, language: Language): void {
    for (const row of this.rows) {
      const value = row.key === 'shield' ? state.shield : state.health;
      const maximum = row.key === 'shield' ? state.maxShield : state.maxHealth;
      const ratio = clamp(value / maximum, 0, 1);
      const percent = Math.ceil(ratio * 100);
      row.label.textContent = `${text(language, row.key)} ${percent}%`;
      row.fill.style.width = `${ratio * 100}%`;
      row.track.setAttribute('aria-label', text(language, row.key));
      row.track.setAttribute('aria-valuenow', String(ratio * 100));
      row.track.setAttribute('aria-valuetext', `${Math.ceil(value)} / ${maximum}`);
    }
  }
}

class DefenseSectors {
  readonly element = document.createElementNS(SVG_NS, 'g');
  private circles = (['hull', 'shield'] as const).map(key => {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.classList.add('hud-defense-sector', `hud-defense-sector--${key}`);
    circle.setAttribute('pathLength', '100');
    circle.setAttribute('stroke-dasharray', '100 100');
    circle.setAttribute('transform', 'rotate(-90)');
    this.element.append(circle);
    return { key, circle };
  });

  constructor(boss: boolean) {
    this.element.classList.add('hud-defense-sectors', boss ? 'hud-defense-sectors--boss' : 'hud-defense-sectors--player');
    this.circles[0]?.circle.setAttribute('r', boss ? '123' : '55');
    this.circles[1]?.circle.setAttribute('r', boss ? '137' : '67');
  }

  update(x: number, y: number, health: number, maxHealth: number, shield: number, maxShield: number): void {
    this.element.setAttribute('transform', `translate(${x} ${y})`);
    this.element.style.display = health > 0 ? '' : 'none';
    for (const { key, circle } of this.circles) {
      const ratio = clamp(key === 'hull' ? health / maxHealth : shield / maxShield, 0, 1);
      circle.style.setProperty('--status', String(ratio));
      circle.setAttribute('stroke-dashoffset', String(100 * (1 - ratio)));
    }
  }

  hide(): void {
    this.element.style.display = 'none';
  }
}

export class GameHud {
  readonly element = document.createElement('div');
  private content = document.createElement('div');
  private score = document.createElement('span');
  private level = document.createElement('span');
  private weapon = document.createElement('span');
  private power = document.createElement('span');
  private phase = document.createElement('span');
  private secondary = document.createElement('div');
  private bombButton = document.createElement('button');
  private message = document.createElement('div');
  private playerBars = new DefenseBars('hud-player-defense');
  private bossBars = new DefenseBars('hud-boss-defense');
  private bossTitle = document.createElement('div');
  private playerSectors = new DefenseSectors(false);
  private bossSectors = new DefenseSectors(true);

  constructor(host: HTMLElement, paint: number, onBomb: () => void) {
    this.element.className = 'game-hud';
    this.element.style.setProperty('--armor-color', `#${paint.toString(16).padStart(6, '0')}`);
    this.content.className = 'hud-content';
    const header = document.createElement('div');
    header.className = 'hud-header';
    for (const [a, b] of [[this.score, this.level], [this.weapon, this.phase]]) {
      const line = document.createElement('div');
      line.className = 'hud-header-line';
      if (a && b) {
        line.append(a);
        if (a === this.weapon) {
          line.classList.add('hud-header-line--loadout');
          line.append(this.power);
        }
        line.append(b);
      }
      header.append(line);
    }
    const sectors = document.createElementNS(SVG_NS, 'svg');
    sectors.classList.add('hud-sectors');
    sectors.setAttribute('viewBox', '0 0 720 1280');
    sectors.setAttribute('aria-hidden', 'true');
    sectors.append(this.playerSectors.element, this.bossSectors.element);
    this.bossTitle.className = 'hud-boss-title';
    this.bossTitle.textContent = 'SENTINEL';
    this.bossBars.element.prepend(this.bossTitle);
    this.message.className = 'hud-message';
    this.secondary.className = 'hud-secondary';
    this.power.className = 'hud-firepower';
    this.bombButton.className = 'hud-bomb-button';
    this.bombButton.type = 'button';
    this.bombButton.addEventListener('click', onBomb);
    this.content.append(sectors, header, this.bossBars.element, this.playerBars.element, this.secondary, this.bombButton);
    this.element.append(this.content, this.message);
    this.bossBars.element.hidden = true;
    this.bossSectors.hide();
    host.append(this.element);
  }

  resize(scale: number): void {
    this.element.style.setProperty('--hud-scale', String(scale));
  }

  update(state: GameHudState, language: Language): void {
    this.score.textContent = `${text(language, 'score')} ${String(state.score).padStart(6, '0')}`;
    this.level.textContent = levelName(language, state.levelName).toUpperCase();
    this.weapon.textContent = `${text(language, state.primaryWeapon)} MK.${state.weaponTier + 1}`;
    this.power.textContent = format(language, 'hudPower', {
      power: state.weaponPower.toLocaleString(language, { maximumFractionDigits: 1 }),
    });
    this.power.title = text(language, 'firepowerHint');
    const cooldown = state.secondaryCooldown <= 0 ? text(language, 'ready') : `${(state.secondaryCooldown / 60).toFixed(1)}s`;
    this.secondary.textContent = state.secondaryWeapon ? `${text(language, state.secondaryWeapon)}\n${cooldown}` : text(language, 'noWeapon');
    this.bombButton.hidden = state.secondaryWeapon !== 'bomb';
    this.bombButton.disabled = state.paused || state.secondaryCooldown > 0 || (state.phase !== 'waves' && state.phase !== 'boss');
    this.bombButton.textContent = `${text(language, 'bomb')}\nSPACE`;
    this.bombButton.setAttribute('aria-label', `${text(language, 'bomb')} — SPACE`);
    this.phase.textContent = state.phase === 'waves'
      ? `${text(language, 'bossCountdown')}: ${Math.max(0, Math.ceil(state.countdown))}s`
      : text(language, state.phase === 'outro' ? state.won ? 'sectorCleared' : 'disconnected' : 'boss');
    this.playerBars.update(state.player, language);
    this.bossBars.element.hidden = !state.boss;
    if (state.boss) this.bossBars.update(state.boss, language);
    else this.bossSectors.hide();
  }

  updatePlayer(x: number, y: number, health: number, maxHealth: number, shield: number, maxShield: number): void {
    this.playerSectors.update(x, y, health, maxHealth, shield, maxShield);
  }

  updateBoss(x: number, y: number, state: DefenseState): void {
    this.bossSectors.update(x, y, state.health, state.maxHealth, state.shield, state.maxShield);
  }

  showMessage(message: string): void {
    this.message.textContent = message;
  }

  fade(alpha: number): void {
    this.content.style.opacity = String(1 - alpha);
  }

  destroy(): void {
    this.element.remove();
  }
}
