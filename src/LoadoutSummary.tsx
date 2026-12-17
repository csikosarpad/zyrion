import { text, type Language } from '@/i18n';
import type { Progress } from '@/types/game-state';

type Loadout = Pick<Progress, 'primaryWeapon' | 'secondaryWeapon' | 'weaponTiers'>;

export function LoadoutSummary({ loadout, language }: { loadout: Loadout; language: Language }) {
  const { primaryWeapon, secondaryWeapon, weaponTiers } = loadout;
  return <>
    <svg className="schematic-connectors" viewBox="0 0 290 220" aria-hidden="true" focusable="false">
      { secondaryWeapon && <path d="M 5 26 L 111 26 L 119 71" /> } 
      <path d="M 285 187 L 183 187 L 180 179 L 167 147" />
      { secondaryWeapon && <circle cx="119" cy="71" r="2" /> }
      <circle cx="167" cy="147" r="2" />
    </svg>
    <dl className="schematic-loadout">
      <div className="schematic-callout schematic-primary"><dt>{text(language, 'primaryWeapon')}</dt>
        <dd>{text(language, primaryWeapon)} · MK.{weaponTiers[primaryWeapon] + 1}</dd></div>
      {secondaryWeapon && (<div className="schematic-callout schematic-secondary"><dt>{text(language, 'secondaryWeapon')}</dt>
        <dd>{secondaryWeapon
          ? `${text(language, secondaryWeapon)} · MK.${weaponTiers[secondaryWeapon] + 1}`
          : text(language, 'noWeapon')}</dd></div>)}
    </dl>
  </>;
}
