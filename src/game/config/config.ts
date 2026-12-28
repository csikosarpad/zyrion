import type { Difficulty, DifficultyMultipliers, SpectralPattern } from '@/types/game-state';
import shopRules from '@/shared/shopRules.json';
import type { EnemyFleet, EnemyKind } from '@/types/enemy';
import type {
  EnemyLoadout,
  HostileWeapon,
  HostileWeaponKind,
  PlayerWeaponKind,
  SecondaryWeapon,
  SecondaryWeaponKind,
} from '@/types/weapon';

export interface EnemyProfile {
  health: number;
  width: number;
  height: number;
  speed: number;
  radius: number;
  reward: number;
}

interface EvasionConfig {
  base: number;
  perLevel: number;
  max: number;
  horizon: number;
  cooldown: number;
  duration: number;
  speed: number;
}

interface CoreConfig {
  difficulties: Record<Difficulty, DifficultyMultipliers>;
  viewport: { width: number; height: number };
  timing: { framesPerSecond: number; maximumDeltaTime: number };
  player: {
    baseHealth: number;
    armorStep: number;
    baseShield: number;
    generatorStep: number;
    keyboardSpeed: number;
    pointerSpeed: number;
    movement: { left: number; rightInset: number; top: number; bottomInset: number };
    collisionRadius: number;
    shieldCooldown: number;
    shieldRegenerationBase: number;
    shieldRegenerationPerGenerator: number;
    projectileInvulnerability: number;
  };
  terrain: { scrollSpeed: number };
  pools: { enemies: number; projectiles: number; hostileBombs: number; explosions: number; playerSpecials: number; spectralWaves: number };
  enemies: {
    profiles: Record<EnemyKind, EnemyProfile>;
    loadouts: Record<EnemyFleet, Record<EnemyKind, EnemyLoadout>>;
    weapons: Record<HostileWeaponKind, HostileWeapon>;
    spawn: { normalMargin: number; turretMargin: number; y: number; rowOffset: number };
    scaling: {
      baselineCapacity: number;
      healthCap: number;
      damageCap: number;
      stageHealthGrowth: number;
      stageDamageGrowth: number;
      stageCooldownGrowth: number;
      scoutFighterLevelHealth: number;
      heavyBomberLevelHealth: number;
      scoutFighterLevelDamage: number;
      turretLevelHealth: number;
    };
    defense: {
      turret: { base: number; perLevel: number; max: number };
      bomber: { base: number; perLevel: number; max: number };
      evasion: EvasionConfig;
      hookEvasion: EvasionConfig;
    };
    movement: {
      heavyPeriod: number;
      heavyAmplitude: number;
      bomberPeriod: number;
      bomberAmplitude: number;
      fighterPeriod: number;
      fighterAmplitude: number;
      scoutPeriod: number;
      scoutAmplitude: number;
    };
  };
  weapons: {
    prices: Record<PlayerWeaponKind, number>;
    primary: {
      baseDamage: Record<'plasma' | 'kinetic' | 'laser', number>;
      speed: Record<'plasma' | 'kinetic' | 'laser', number>;
      damagePerTier: number;
      baseCooldown: number;
      minimumCooldown: number;
      cooldownReductionPerTier: number;
      doubleBarrels: number;
      tripleBarrels: number;
      tripleBarrelTier: number;
      kineticSpreadAngle: number;
      kineticOverdriveSpreadAngle: number;
      kineticOverdriveDuration: number;
      kineticOverdriveCooldown: number;
      laserWidthPerTier: number;
      laserHeatHits: number;
      laserHeatDamageMultiplier: number;
      plasmaSplashRadius: number;
      plasmaSplashDamageMultiplier: number;
      plasmaShieldMultiplier: number;
    };
    secondary: Record<SecondaryWeaponKind, SecondaryWeapon>;
    secondaryDamagePerTier: number;
    playerSpecial: {
      waveStartRadius: number;
      waveHalfWidth: number;
      waveExpansionSpeed: number;
      waveProjectileSweepRadius: number;
      waveFullIntensityTier: number;
      blastVisualDuration: number;
      bombLaunchOffset: number;
    };
  };
  upgrades: { defenseLimit: number; weaponLimitByDifficulty: Record<Difficulty, number>; basePrice: number };
  progression: {
    weaponUnlockLevels: Record<PlayerWeaponKind, number>;
    calibrationUnlockLevel: number;
    calibrationDamageMultiplier: number;
    calibrationDefenseMultiplier: number;
    repeatCreditPercent: number;
    repeatXpPercent: number;
  };
  gates: {
    damagePerSecond: number;
    poleHealth: number;
    poleRadius: number;
    reward: number;
    periodicOff: number;
    periodicWarning: number;
    periodicDuration: number;
    beamHalfHeight: number;
  };
  boss: {
    phaseTwoThreshold: number;
    phaseOneThreshold: number;
    shieldFraction: number;
    entryAge: number;
    targetY: number;
    approachSpeed: number;
    chaseSpeed: number;
    contactDamagePerSecond: number;
    contactRadiusPadding: number;
    initialCooldown: number;
    minimumRageCooldown: number;
    rageCooldownReduction: number;
    movement: { left: number; rightInset: number; bottomInset: number };
    spectral: {
      warning: number;
      cooldown: number;
      speed: number;
      damage: number;
      halfWidth: number;
      maximumRadius: number;
      patterns: Record<EnemyFleet, readonly SpectralPattern[]>;
    };
  };
  bomber: {
    warning: number;
    speed: number;
    damage: number;
    cooldown: number;
    launchOffset: number;
    steering: number;
    maximumAge: number;
    detonationRadius: number;
  };
  pickups: {
    poolSize: number;
    firstAt: number;
    interval: number;
    firstLevelInterval: number;
    speed: number;
    radius: number;
    health: number;
    shield: number;
    edgeInset: number;
    noticeDuration: number;
    emergencyHealthThreshold: number;
    emergencyShieldThreshold: number;
    emergencyCooldown: number;
    firstLevelEmergencyCooldown: number;
    emergencyOffset: number;
    threatHorizon: number;
  };
  visuals: {
    hitGlowDuration: number;
    hitGlowAlpha: number;
    hudRefresh: number;
    dangerLowThreshold: number;
    dangerCriticalThreshold: number;
    dangerLowFrequency: number;
    dangerCriticalFrequency: number;
    dangerMaximumAlpha: number;
    explosionFrameTime: number;
  };
}

export const CORE_CONFIG = {
  difficulties: {
    easy: { healthPercent: 100, damagePercent: 100, rewardPercent: 100 },
    normal: { healthPercent: 200, damagePercent: 185, rewardPercent: 115 },
    hard: { healthPercent: 320, damagePercent: 300, rewardPercent: 130 },
    nightmare: { healthPercent: 440, damagePercent: 410, rewardPercent: 150 },
  },
  viewport: { width: 720, height: 1280 },
  timing: { framesPerSecond: 60, maximumDeltaTime: 3 },
  player: {
    baseHealth: 100, armorStep: 30, baseShield: 60, generatorStep: 25,
    keyboardSpeed: 7, pointerSpeed: 8,
    movement: { left: 70, rightInset: 70, top: 165, bottomInset: 170 },
    collisionRadius: 20, shieldCooldown: 180,
    shieldRegenerationBase: 0.06, shieldRegenerationPerGenerator: 0.03,
    projectileInvulnerability: 35,
  },
  terrain: { scrollSpeed: 1.3 },
  pools: { enemies: 40, projectiles: 320, hostileBombs: 24, explosions: 48, playerSpecials: 4, spectralWaves: 4 },
  enemies: {
    defense: {
      turret: { base: 0.03, perLevel: 0.02, max: 0.15 },
      bomber: { base: 0.02, perLevel: 0.02, max: 0.12 },
      evasion: { base: 0.1, perLevel: 0.05, max: 0.3, horizon: 30, cooldown: 180, duration: 21, speed: 5 },
      hookEvasion: { base: 0.6, perLevel: 0, max: 0.6, horizon: 20, cooldown: 120, duration: 12, speed: 9 },
    },
    profiles: {
      scout: { health: 12, width: 56, height: 62, speed: 3.5, radius: 24, reward: 10 },
      fighter: { health: 24, width: 72, height: 78, speed: 2.5, radius: 28, reward: 15 },
      heavy: { health: 48, width: 92, height: 98, speed: 1.9, radius: 36, reward: 25 },
      bomber: { health: 36, width: 96, height: 78, speed: 1.8, radius: 36, reward: 30 },
      raider: { health: 24, width: 72, height: 78, speed: 4, radius: 28, reward: 15 },
      backstabber: { health: 24, width: 68, height: 76, speed: 6, radius: 27, reward: 15 },
      hook: { health: 48, width: 68, height: 76, speed: 9, radius: 27, reward: 15 },
      turret: { health: 180, width: 76, height: 85, speed: 1.3, radius: 37, reward: 35 },
      boss: { health: 0, width: 210, height: 228, speed: 2, radius: 65, reward: 150 },
    },
    loadouts: {
      harbor: {
        scout: { primary: 'laser', secondary: null }, fighter: { primary: 'plasma', secondary: null },
        heavy: { primary: 'plasmaSpread', secondary: null }, bomber: { primary: 'plasma', secondary: null },
        raider: { primary: 'raiderLaser', secondary: null }, backstabber: { primary: 'ambushPlasma', secondary: null }, hook: { primary: 'laser', secondary: null },
        turret: { primary: 'flak', secondary: null }, boss: { primary: 'bossFan', secondary: 'bossCannon' },
      },
      fortress: {
        scout: { primary: 'laser', secondary: null }, fighter: { primary: 'plasmaSpread', secondary: null },
        heavy: { primary: 'plasmaSpread', secondary: null }, bomber: { primary: 'plasmaSpread', secondary: null },
        raider: { primary: 'raiderLaser', secondary: null }, backstabber: { primary: 'ambushPlasma', secondary: null }, hook: { primary: 'laser', secondary: null },
        turret: { primary: 'doubleFlak', secondary: null }, boss: { primary: 'laserRing', secondary: 'tripleCannon' },
      },
      reactor: {
        scout: { primary: 'greenLaser', secondary: null }, fighter: { primary: 'greenLaser', secondary: null },
        heavy: { primary: 'reactorFan', secondary: null }, bomber: { primary: 'greenLaser', secondary: null },
        raider: { primary: 'raiderLaser', secondary: null }, backstabber: { primary: 'ambushPlasma', secondary: null }, hook: { primary: 'laser', secondary: null },
        turret: { primary: 'reactorPlasma', secondary: null }, boss: { primary: 'reactorFan', secondary: 'wideCannon' },
      },
      antarctic: {
        scout: { primary: 'laser', secondary: null }, fighter: { primary: 'plasmaSpread', secondary: null },
        heavy: { primary: 'reactorFan', secondary: null }, bomber: { primary: 'plasma', secondary: null },
        raider: { primary: 'raiderLaser', secondary: null }, backstabber: { primary: 'ambushPlasma', secondary: null }, hook: { primary: 'laser', secondary: null },
        turret: { primary: 'doubleFlak', secondary: null }, boss: { primary: 'bossFan', secondary: 'wideCannon' },
      },
    },
    weapons: {
      laser: { pattern: 'aimed', projectile: 'laser', damage: 12, cooldown: 150, speed: 4.5, shots: 1, spread: 0, sound: 'enemyLaser' },
      plasma: { pattern: 'aimed', projectile: 'plasma', damage: 16, cooldown: 180, speed: 3.6, shots: 1, spread: 0, sound: 'enemyPlasma' },
      bossFan: { pattern: 'aimed', projectile: 'laser', damage: 18, cooldown: 65, speed: 4.5, shots: 5, spread: 0.22, sound: 'bossLaser' },
      bossCannon: { pattern: 'aimed', projectile: 'heavyPlasma', damage: 24, cooldown: 140, speed: 3.2, shots: 2, spread: 0.18, sound: 'bossCannon' },
      flak: { pattern: 'aimed', projectile: 'turretBolt', damage: 14, cooldown: 120, speed: 7.6, shots: 1, spread: 0, sound: 'turretCannon' },
      plasmaSpread: { pattern: 'aimed', projectile: 'plasma', damage: 14, cooldown: 240, speed: 3.6, shots: 3, spread: 0.2, sound: 'enemyPlasma' },
      doubleFlak: { pattern: 'aimed', projectile: 'turretBolt', damage: 14, cooldown: 150, speed: 7.6, shots: 2, spread: 0, sound: 'turretCannon' },
      laserRing: { pattern: 'radial', projectile: 'laser', damage: 18, cooldown: 110, speed: 3.8, shots: 8, spread: 0, sound: 'bossLaser' },
      tripleCannon: { pattern: 'aimed', projectile: 'heavyPlasma', damage: 24, cooldown: 200, speed: 3.2, shots: 3, spread: 0.16, sound: 'bossCannon' },
      greenLaser: { pattern: 'aimed', projectile: 'greenLaser', damage: 14, cooldown: 135, speed: 5.4, shots: 1, spread: 0, sound: 'enemyLaser' },
      reactorFan: { pattern: 'aimed', projectile: 'greenLaser', damage: 18, cooldown: 90, speed: 5, shots: 3, spread: 0.12, sound: 'bossLaser' },
      wideCannon: { pattern: 'aimed', projectile: 'heavyPlasma', damage: 24, cooldown: 220, speed: 2.8, shots: 5, spread: 0.24, sound: 'bossCannon' },
      reactorPlasma: { pattern: 'aimed', projectile: 'turretBolt', damage: 16, cooldown: 240, speed: 7.6, shots: 3, spread: 0.18, sound: 'enemyPlasma' },
      bossAssault: { pattern: 'aimed', projectile: 'flak', damage: 14, cooldown: 180, speed: 3.8, shots: 3, spread: 0.18, sound: 'turretCannon' },
      raiderLaser: { pattern: 'aimed', projectile: 'laser', damage: 12, cooldown: 45, speed: 7, shots: 1, spread: 0, sound: 'enemyLaser' },
      ambushPlasma: { pattern: 'aimed', projectile: 'plasma', damage: 12, cooldown: 100, speed: 3.6, shots: 3, spread: 0.2, sound: 'enemyPlasma', range: 250 },
    },
    spawn: { normalMargin: 70, turretMargin: 150, y: -60, rowOffset: 65 },
    scaling: {
      baselineCapacity: 160, healthCap: 2.25, damageCap: 1.5,
      stageHealthGrowth: 1.2, stageDamageGrowth: 0.4, stageCooldownGrowth: 0.25,
      scoutFighterLevelHealth: 6, heavyBomberLevelHealth: 6, scoutFighterLevelDamage: 0.15, turretLevelHealth: 30,
    },
    movement: {
      heavyPeriod: 58, heavyAmplitude: 18, bomberPeriod: 52, bomberAmplitude: 10,
      fighterPeriod: 35, fighterAmplitude: 96, scoutPeriod: 40, scoutAmplitude: 28,
    },
  },
  weapons: {
    prices: shopRules.prices,
    primary: {
      baseDamage: { kinetic: 6, plasma: 8, laser: 10 },
      speed: { kinetic: 20, plasma: 16, laser: 26 },
      damagePerTier: 2, baseCooldown: 12, minimumCooldown: 7, cooldownReductionPerTier: 1,
      doubleBarrels: 2, tripleBarrels: 3, tripleBarrelTier: 2,
      kineticSpreadAngle: 0.04, kineticOverdriveSpreadAngle: 0.02,
      kineticOverdriveDuration: 90, kineticOverdriveCooldown: 6,
      laserWidthPerTier: 0.12, laserHeatHits: 5, laserHeatDamageMultiplier: 1.15,
      plasmaSplashRadius: 50, plasmaSplashDamageMultiplier: 0.5, plasmaShieldMultiplier: 1.25,
    },
    secondary: {
      energyWave: { damage: 30, cooldown: 180, range: 520, delay: 0, sound: 'bossLaser' },
      bomb: { damage: 80, cooldown: 480, range: 220, delay: 36, sound: 'bossCannon' },
    },
    secondaryDamagePerTier: 0.25,
    playerSpecial: {
      waveStartRadius: 55, waveHalfWidth: 55, waveExpansionSpeed: 8,
      waveProjectileSweepRadius: 6, waveFullIntensityTier: 5,
      blastVisualDuration: 30, bombLaunchOffset: 180,
    },
  },
  upgrades: shopRules.upgrades,
  progression: {
    weaponUnlockLevels: shopRules.weaponUnlockLevels,
    calibrationUnlockLevel: 4, calibrationDamageMultiplier: 1.25, calibrationDefenseMultiplier: 1.2,
    repeatCreditPercent: 35, repeatXpPercent: 35,
  },
  gates: {
    damagePerSecond: 90, poleHealth: 150, poleRadius: 37, reward: 35,
    periodicOff: 3, periodicWarning: 1, periodicDuration: 6, beamHalfHeight: 26,
  },
  boss: {
    phaseTwoThreshold: 0.3, phaseOneThreshold: 0.5, shieldFraction: 0.25,
    entryAge: 180, targetY: 255, approachSpeed: 2, chaseSpeed: 3,
    contactDamagePerSecond: 90, contactRadiusPadding: 20,
    initialCooldown: 75, minimumRageCooldown: 25, rageCooldownReduction: 30,
    movement: { left: 137, rightInset: 137, bottomInset: 230 },
    spectral: {
      warning: 48, cooldown: 180, speed: 6, damage: 35, halfWidth: 1 / 64, maximumRadius: 1600,
      patterns: {
        harbor: [{ gapCount: 6, gapWidth: Math.PI / 9, rotationSpeed: 0, delay: 0 }],
        fortress: [{ gapCount: 6, gapWidth: Math.PI / 9, rotationSpeed: Math.PI / 360, delay: 0 }],
        reactor: [
          { gapCount: 4, gapWidth: Math.PI / 6, rotationSpeed: 0, delay: 0 },
          { gapCount: 8, gapWidth: Math.PI / 12, rotationSpeed: 0, delay: 36 },
        ],
        antarctic: [
          { gapCount: 8, gapWidth: Math.PI / 12, rotationSpeed: Math.PI / 360, delay: 0 },
          { gapCount: 8, gapWidth: Math.PI / 12, rotationSpeed: -Math.PI / 360, delay: 36 },
        ],
      },
    },
  },
  bomber: {
    warning: 48, speed: 3.4, damage: 30, cooldown: 70, launchOffset: 35,
    steering: 0.09, maximumAge: 240, detonationRadius: 75,
  },
  pickups: {
    poolSize: 8, firstAt: 12, interval: 18, firstLevelInterval: 12, speed: 2.4, radius: 40,
    health: 25, shield: 25, edgeInset: 90, noticeDuration: 108,
    emergencyHealthThreshold: 0.3, emergencyShieldThreshold: 0.25,
    emergencyCooldown: 30, firstLevelEmergencyCooldown: 20, emergencyOffset: 180, threatHorizon: 60,
  },
  visuals: {
    hitGlowDuration: 8, hitGlowAlpha: 0.72, hudRefresh: 6,
    dangerLowThreshold: 0.3, dangerCriticalThreshold: 0.1,
    dangerLowFrequency: 0.35, dangerCriticalFrequency: 0.9, dangerMaximumAlpha: 0.12,
    explosionFrameTime: 4,
  },
} as const satisfies CoreConfig;
