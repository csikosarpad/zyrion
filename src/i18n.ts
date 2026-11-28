export type Language = 'hu' | 'en';

const hu = {
  home: 'Zyrion főoldal', program: 'VADÁSZGÉP PROGRAM / 01',
  headline1: 'A következő', headline2: 'frontvonal', headline3: 'rád vár.',
  intro1: 'Törd át a flottát. Győzd le a Sentinelt.', intro2: 'Építs egy erősebb hajót.',
  credits: 'RENDELKEZÉSRE ÁLLÓ KREDIT', missions: 'KÜLDETÉSEK', sectors: '02 SZEKTOR',
  level1: 'Neonkikötő', biome1: 'ORBITÁLIS IPARI ZÓNA', level2: 'Ibolya-front', biome2: 'MÉLYŰRI ERŐD',
  locked: 'ZÁROLT', hangar: 'HANGÁR', modules: 'MODULOK',
  weapon: 'Plazmafegyver', armor: 'Páncélzat', generator: 'Pajzsgenerátor', paint: 'FESTÉS',
  cyan: 'Cián', violet: 'Ibolya', gold: 'Arany', skinLabel: '{color} festés', skinCost: ', 100 kredit',
  select: 'Kiválasztás', controls: 'IRÁNYÍTÁS', arrows: 'nyilak', movement: 'mozgás', shooting: 'lövés',
  pause: 'szünet', pointerControls: 'Érintés / húzás · mozgás és lövés',
  prototype: 'PROTOTÍPUS v0.1', localSave: 'HELYI MENTÉS', combat: 'ÉLES BEVETÉS',
  sector: 'SZEKTOR', standby: 'KÉSZENLÉT', systemsReady: 'RENDSZEREK KÉSZEN',
  ready1: 'Indulhatunk,', ready2: 'pilóta?', chooseMission: 'Válassz egy küldetést, és lépj a frontvonalra.',
  startMission: 'KÜLDETÉS INDÍTÁSA', endlessNote: 'A háttér végtelen. A küldetés a főellenfél legyőzésével ér véget.',
  systemError: 'RENDSZERHIBA', sectorCleared: 'SZEKTOR MEGTISZTÍTVA', disconnected: 'KAPCSOLAT MEGSZAKADT',
  launchFailed: 'Nem sikerült elindulni.', victory: 'Küldetés teljesítve.', defeat: 'Hajó elveszítve.',
  result: 'Pontszám: {score}. A megszerzett kreditek megmaradnak.', backHangar: 'VISSZA A HANGÁRBA',
  assault: 'VERTIKÁLIS TÁMADÁS', abortMission: 'KÜLDETÉS MEGSZAKÍTÁSA',
  canvasLabel: 'Zyrion játéktér. Mozgás: WASD vagy nyilak; lövés: szóköz.',
  paused: 'SZÜNET\nP / ESC a folytatáshoz', score: 'PONT', shield: 'PAJZS', hull: 'PÁNCÉL',
  plasma: 'PLAZMA', boss: 'FŐELLENSÉG', bossCountdown: 'BOSS', bossDestroyed: 'SENTINEL MEGSEMMISÍTVE',
  shipDestroyed: 'HAJÓ MEGSEMMISÍTVE',
  shipPreview: 'Saját hajó előnézete',
  engineError: 'A grafikus motor nem indult el. Ellenőrizd a böngésző WebGL-támogatását.',
  spriteLoadError: 'A sprite-grafikák betöltése sikertelen. Ellenőrizd a kapcsolatot, majd indítsd újra a menetet.',
  saveLoadError: 'A mentés nem tölthető be. A játék alapállapottal indul; a hibás mentést nem írjuk felül.',
  saveWriteError: 'A mentés sikertelen. Az előrehaladás csak ebben a munkamenetben marad meg.',
  maxUpgrade: 'A modul már maximális szintű.', insufficientCredits: 'Nincs elegendő kredit.',
  purchaseError: 'A vásárlás sikertelen.', skinCreditsError: 'Nincs elegendő kredit a skinhez.',
  invalidLevel: 'Zárolt vagy ismeretlen pálya.', settingsError: 'A nyelvi beállítás nem menthető vagy nem tölthető be.',
  soundOn: 'HANG BEKAPCSOLÁSA (M)', soundOff: 'HANG KIKAPCSOLÁSA (M)', musicVolume: 'Zene', effectsVolume: 'Effektek',
  mute: 'némítás / feloldás', audioBlocked: 'A böngésző a hangindításhoz kattintást vagy billentyűnyomást kér.',
  audioError: 'A hang betöltése vagy lejátszása sikertelen. Próbáld újra a hang bekapcsolását.',
  creditsTitle: 'ZENE ÉS HANGFORRÁSOK', creditsButton: 'ZENE / FORRÁSOK', close: 'BEZÁRÁS',
  sourceNotes: 'Az alkotók és források eredeti jegyzéke:', languageLabel: 'Nyelv',
};

const en: Record<keyof typeof hu, string> = {
  home: 'Zyrion home', program: 'STARFIGHTER PROGRAM / 01',
  headline1: 'The next', headline2: 'frontline', headline3: 'awaits you.',
  intro1: 'Break through the fleet. Defeat the Sentinel.', intro2: 'Build a stronger ship.',
  credits: 'AVAILABLE CREDITS', missions: 'MISSIONS', sectors: '02 SECTORS',
  level1: 'Neon Harbor', biome1: 'ORBITAL INDUSTRIAL ZONE', level2: 'Violet Front', biome2: 'DEEP SPACE FORTRESS',
  locked: 'LOCKED', hangar: 'HANGAR', modules: 'MODULES',
  weapon: 'Plasma weapon', armor: 'Armor', generator: 'Shield generator', paint: 'PAINT',
  cyan: 'Cyan', violet: 'Violet', gold: 'Gold', skinLabel: '{color} paint', skinCost: ', 100 credits',
  select: 'Select', controls: 'CONTROLS', arrows: 'arrows', movement: 'move', shooting: 'fire',
  pause: 'pause', pointerControls: 'Touch / drag · move and fire',
  prototype: 'PROTOTYPE v0.1', localSave: 'LOCAL SAVE', combat: 'LIVE COMBAT',
  sector: 'SECTOR', standby: 'STANDBY', systemsReady: 'SYSTEMS READY',
  ready1: 'Ready to fly,', ready2: 'pilot?', chooseMission: 'Choose a mission and join the frontline.',
  startMission: 'START MISSION', endlessNote: 'The background is endless. Defeat the boss to complete the mission.',
  systemError: 'SYSTEM ERROR', sectorCleared: 'SECTOR CLEARED', disconnected: 'CONNECTION LOST',
  launchFailed: 'Launch failed.', victory: 'Mission complete.', defeat: 'Ship lost.',
  result: 'Score: {score}. Earned credits are retained.', backHangar: 'BACK TO HANGAR',
  assault: 'VERTICAL ASSAULT', abortMission: 'ABORT MISSION',
  canvasLabel: 'Zyrion game area. Move: WASD or arrows; fire: space.',
  paused: 'PAUSED\nP / ESC to resume', score: 'SCORE', shield: 'SHIELD', hull: 'ARMOR',
  plasma: 'PLASMA', boss: 'BOSS FIGHT', bossCountdown: 'BOSS', bossDestroyed: 'SENTINEL DESTROYED',
  shipDestroyed: 'SHIP DESTROYED',
  shipPreview: 'Your ship preview',
  engineError: 'The graphics engine could not start. Check your browser WebGL support.',
  spriteLoadError: 'Sprite graphics could not be loaded. Check your connection, then start the mission again.',
  saveLoadError: 'Your save could not be loaded. Starting with default progress; the damaged save will not be overwritten.',
  saveWriteError: 'Saving failed. Progress will only remain in this session.',
  maxUpgrade: 'This module is already at maximum level.', insufficientCredits: 'Not enough credits.',
  purchaseError: 'Purchase failed.', skinCreditsError: 'Not enough credits for this skin.',
  invalidLevel: 'Locked or unknown level.', settingsError: 'The language preference could not be saved or loaded.',
  soundOn: 'ENABLE SOUND (M)', soundOff: 'DISABLE SOUND (M)', musicVolume: 'Music', effectsVolume: 'Effects',
  mute: 'mute / unmute', audioBlocked: 'Your browser requires a click or key press to start audio.',
  audioError: 'Audio could not be loaded or played. Try enabling sound again.',
  creditsTitle: 'MUSIC AND SOUND SOURCES', creditsButton: 'MUSIC / SOURCES', close: 'CLOSE',
  sourceNotes: 'Original creator and source notes:', languageLabel: 'Language',
};

export type TextKey = keyof typeof hu;
export function text(language: Language, key: TextKey): string {
  return (language === 'hu' ? hu : en)[key];
}
export function format(language: Language, key: TextKey, values: Record<string, string | number>): string {
  let result = text(language, key);
  for (const [name, value] of Object.entries(values)) result = result.replaceAll(`{${name}}`, String(value));
  return result;
}
export function levelName(language: Language, id: number): string {
  if (id !== 1 && id !== 2) throw new Error(text(language, 'invalidLevel'));
  return text(language, id === 1 ? 'level1' : 'level2');
}
export function biomeName(language: Language, id: number): string {
  if (id !== 1 && id !== 2) throw new Error(text(language, 'invalidLevel'));
  return text(language, id === 1 ? 'biome1' : 'biome2');
}

export class GameRuleError extends Error {
  readonly key: TextKey;
  constructor(key: TextKey) {
    super(text('hu', key));
    this.key = key;
  }
}
