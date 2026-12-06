import { useState } from "react";
import { defaultMoleSettings, moleChoices, moleRules, type MoleSettings } from "../../../shared/play/mole.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";

const icons = {
  time: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  rounds: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
};

export function MoleSetup({ game, initial, players, onClose, onStart }: SetupProps<MoleSettings>) {
  const [s, setS] = useState<MoleSettings>(() => moleRules.cleanSettings(initial ?? defaultMoleSettings));
  const set = <K extends keyof MoleSettings>(key: K, value: MoleSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));

  return (
    <SetupSheet
      game={game}
      blurb="Everyone knows the place but the mole. Ask out loud, find who’s bluffing."
      players={players}
      minPlayers={moleRules.minPlayers}
      maxPlayers={moleRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultMoleSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="mole-time" icon={icons.time} label="Round time" hint="Then everyone votes">
        <NumberSelect id="mole-time" value={s.roundTime} options={moleChoices.roundTime} format={(n) => `${n / 60} minutes`} onChange={(n) => set("roundTime", n)} />
      </SettingRow>
      <SettingRow id="mole-rounds" icon={icons.rounds} label="Rounds" hint="A new place and mole each round">
        <NumberSelect id="mole-rounds" value={s.rounds} options={moleChoices.rounds} onChange={(n) => set("rounds", n)} />
      </SettingRow>
    </SetupSheet>
  );
}
