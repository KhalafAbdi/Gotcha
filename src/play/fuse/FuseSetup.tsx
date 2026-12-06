import { useState } from "react";
import { defaultFuseSettings, fuseChoices, fuseRules, fuseSpread, type FuseDifficulty, type FuseMode, type FuseSettings } from "../../../shared/play/fuse.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";
import "./fuse.css";

const icons = {
  lives: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  fuse: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  mode: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  difficulty: "M4 20V10M10 20V4M16 20v-7M22 20H2",
};

export function FuseSetup({ game, initial, players, onClose, onStart }: SetupProps<FuseSettings>) {
  const [s, setS] = useState<FuseSettings>(() => fuseRules.cleanSettings(initial ?? defaultFuseSettings));
  const set = <K extends keyof FuseSettings>(key: K, value: FuseSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const spread = fuseSpread[s.mode];

  return (
    <SetupSheet
      game={game}
      blurb="Type a word with the letters shown, then the bomb is the next person’s problem. It blows when it likes."
      players={players}
      minPlayers={fuseRules.minPlayers}
      maxPlayers={fuseRules.maxPlayers}
      problem={fuseRules.settingsProblem(s, players)}
      onReset={() => setS(defaultFuseSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="fuse-lives" icon={icons.lives} label="Lives" hint="Use every letter to win one back">
        <NumberSelect id="fuse-lives" value={s.lives} options={fuseChoices.lives} onChange={(n) => set("lives", n)} />
      </SettingRow>
      <SettingRow id="fuse-time" icon={icons.fuse} label="Fuse" hint="Hidden: nobody knows when it blows">
        <NumberSelect id="fuse-time" value={s.minFuse} options={fuseChoices.minFuse} format={(n) => `${n}–${n + spread} seconds`} onChange={(n) => set("minFuse", n)} />
      </SettingRow>
      <SettingRow id="fuse-mode" icon={icons.mode} label="The fuse burns">
        <select id="fuse-mode" className="select" value={s.mode} onChange={(e) => set("mode", e.target.value as FuseMode)}>
          <option value="bomb">On, across turns</option>
          <option value="turn">Fresh each turn</option>
        </select>
      </SettingRow>
      <SettingRow id="fuse-difficulty" icon={icons.difficulty} label="Letters" hint="How hard the letters are to fit">
        <select id="fuse-difficulty" className="select" value={s.difficulty} onChange={(e) => set("difficulty", e.target.value as FuseDifficulty)}>
          <option value="easy">Easy</option>
          <option value="normal">Normal</option>
          <option value="hard">Hard</option>
        </select>
      </SettingRow>
    </SetupSheet>
  );
}
