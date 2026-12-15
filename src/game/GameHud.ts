import type { DemoSkill, DefenseState, GameHudState, PickupKind } from '@/types/game-state';
import { format, formatDefeats, levelName, text, type Language, type TextKey } from '@/i18n';
import type { WaveOrientation } from '@/types/weapon';
import { clamp } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';
import './hud.css';

const waveDisplay: Record<WaveOrientation, { arrows: string; label: TextKey }> = {
  side: { arrows: '← →', label: 'waveSide' },
  forward: { arrows: '↖ ↗', label: 'waveForward' },
  straightForward: { arrows: '↑', label: 'waveStraightForward' },
  backward: { arrows: '↙ ↘', label: 'waveBackward' },
  straightBackward: { arrows: '↓', label: 'waveStraightBackward' },
  leftForward: { arrows: '↖ ↘', label: 'waveLeftForward' },
  rightForward: { arrows: '↙ ↗', label: 'waveRightForward' },
};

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

export class GameHud {
  readonly element = document.createElement('div');
  private content = document.createElement('div');
  private score = document.createElement('span');
  private defeats = document.createElement('div');
  private level = document.createElement('span');
  private weapon = document.createElement('span');
  private power = document.createElement('span');
  private phase = document.createElement('span');
  private secondary = document.createElement('div');
  private pauseButton = document.createElement('button');
  private bombButton = document.createElement('button');
  private waveButton = document.createElement('button');
  private message = document.createElement('div');
  private pickupNotice = document.createElement('div');
  private demoPilotNotice = document.createElement('div');
  private playerBars = new DefenseBars('hud-player-defense');
  private bossBars = new DefenseBars('hud-boss-defense');
  private bossTitle = document.createElement('div');

  constructor(host: HTMLElement, paint: number, actions: {
    bomb: () => void;
    pause: () => void;
    waveDirection: () => void;
  }) {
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
    this.defeats.className = 'hud-defeats';
    header.append(this.defeats);
    this.bossTitle.className = 'hud-boss-title';
    this.bossTitle.textContent = 'SENTINEL';
    this.bossBars.element.prepend(this.bossTitle);
    this.message.className = 'hud-message';
    this.pickupNotice.className = 'hud-pickup-notice';
    this.pickupNotice.setAttribute('role', 'status');
    this.pickupNotice.setAttribute('aria-live', 'polite');
    this.demoPilotNotice.className = 'hud-demo-pilot';
    this.demoPilotNotice.setAttribute('role', 'status');
    this.secondary.className = 'hud-secondary';
    this.power.className = 'hud-firepower';
    const controls = document.createElement('div');
    controls.className = 'hud-controls';
    for (const [button, action] of [
      [this.pauseButton, actions.pause],
      [this.bombButton, actions.bomb],
      [this.waveButton, actions.waveDirection],
    ] as const) {
      button.className = 'hud-control-button';
      button.type = 'button';
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || button.disabled) return;
        event.preventDefault();
        action();
      });
      button.addEventListener('click', event => {
        if (event.detail === 0) action();
      });
      controls.append(button);
    }
    this.pauseButton.classList.add('hud-control-button--icon');
    this.waveButton.classList.add('hud-control-button--icon');
    this.content.append(header, this.bossBars.element, this.playerBars.element, this.secondary, controls);
    this.element.append(this.content, this.message, this.pickupNotice, this.demoPilotNotice);
    this.bossBars.element.hidden = true;
    host.append(this.element);
  }

  resize(scale: number): void {
    this.element.style.setProperty('--hud-scale', String(scale));
  }

  update(state: GameHudState, language: Language): void {
    this.score.textContent = `${text(language, 'score')} ${String(state.score).padStart(6, '0')}`;
    this.defeats.textContent = formatDefeats(language, state.defeats);
    this.level.textContent = levelName(language, state.levelName).toUpperCase();
    this.weapon.textContent = `${text(language, state.primaryWeapon)} MK.${state.weaponTier + 1}`;
    this.power.textContent = format(language, 'hudPower', {
      power: state.weaponPower.toLocaleString(language, { maximumFractionDigits: 1 }),
    });
    this.power.title = text(language, 'hudFirepowerHint');
    const cooldown = state.secondaryCooldown <= 0 ? text(language, 'ready')
      : `${(state.secondaryCooldown / CORE_CONFIG.timing.framesPerSecond).toFixed(1)}s`;
    this.secondary.textContent = state.secondaryWeapon === 'energyWave' ? `≋\n${cooldown}`
      : state.secondaryWeapon ? `${text(language, state.secondaryWeapon)}\n${cooldown}` : text(language, 'noWeapon');
    this.secondary.setAttribute('aria-label', state.secondaryWeapon
      ? `${text(language, state.secondaryWeapon)}: ${cooldown}` : text(language, 'noWeapon'));
    const active = state.phase === 'waves' || state.phase === 'boss';
    this.pauseButton.disabled = state.phase === 'won' || state.phase === 'lost';
    this.pauseButton.textContent = state.paused ? '▶' : 'Ⅱ';
    this.pauseButton.setAttribute('aria-label', text(language, state.paused ? 'resume' : 'pause'));
    this.pauseButton.title = text(language, state.paused ? 'resume' : 'pause');
    this.pauseButton.setAttribute('aria-pressed', String(state.paused));
    this.bombButton.hidden = state.secondaryWeapon !== 'bomb';
    this.bombButton.disabled = state.paused || state.secondaryCooldown > 0 || !active;
    this.bombButton.textContent = `${text(language, 'bomb')}\n${cooldown}`;
    this.waveButton.hidden = state.secondaryWeapon !== 'energyWave';
    this.waveButton.disabled = state.paused || !active;
    const wave = waveDisplay[state.waveOrientation];
    this.waveButton.textContent = `≋\n${wave.arrows}`;
    this.waveButton.setAttribute('aria-label', `${text(language, 'waveDirection')}: ${text(language, wave.label)}`);
    this.waveButton.title = this.waveButton.getAttribute('aria-label') ?? '';
    this.phase.textContent = state.phase === 'waves'
      ? `${text(language, 'bossCountdown')}: ${Math.max(0, Math.ceil(state.countdown))}s`
      : text(language, state.phase === 'outro' ? state.won ? 'sectorCleared' : 'disconnected' : 'boss');
    this.playerBars.update(state.player, language);
    this.bossBars.element.hidden = !state.boss;
    if (state.boss) this.bossBars.update(state.boss, language);
  }

  showMessage(message: string): void {
    this.message.textContent = message;
  }

  showPickupNotice(kind: PickupKind, language: Language): void {
    const key = kind === 'energy' ? 'pickupHealth' : 'pickupShield';
    this.pickupNotice.textContent = text(language, key);
    this.pickupNotice.classList.add('hud-pickup-notice--visible');
  }

  clearPickupNotice(): void {
    this.pickupNotice.classList.remove('hud-pickup-notice--visible');
    this.pickupNotice.textContent = '';
  }

  showDemoPilot(skill: DemoSkill, language: Language): void {
    const key = skill === 'beginner' ? 'demoBeginner' : skill === 'advanced' ? 'demoAdvanced' : 'demoExpert';
    this.demoPilotNotice.textContent = text(language, key);
    this.demoPilotNotice.hidden = false;
  }

  clearDemoPilot(): void {
    this.demoPilotNotice.hidden = true;
    this.demoPilotNotice.textContent = '';
  }

  fade(alpha: number): void {
    this.content.style.opacity = String(1 - alpha);
  }

  destroy(): void {
    this.element.remove();
  }
}
