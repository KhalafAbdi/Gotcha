import { useState } from "react";
import { oneWordChoices, oneWordDefaults, oneWordRules, type OneWordSettings } from "../../../shared/play/one-word.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";

const icons = {
  clueTime: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  guessTime: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
};

export function OneWordSetup({ game, initial, players, onClose, onStart }: SetupProps<OneWordSettings>) {
  const [s, setS] = useState<OneWordSettings>(() => oneWordRules.cleanSettings(initial ?? oneWordDefaults));
  const set = <K extends keyof OneWordSettings>(key: K, value: OneWordSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));

  return (
    <SetupSheet
      game={game}
      blurb="13 cards, one guesser a card. Everyone else writes one clue; matching clues cancel."
      players={players}
      minPlayers={oneWordRules.minPlayers}
      maxPlayers={oneWordRules.maxPlayers}
      problem={null}
      onReset={() => setS(oneWordDefaults)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="one-word-clue-time" icon={icons.clueTime} label="Clue time" hint="To write your clue">
        <NumberSelect id="one-word-clue-time" value={s.clueTime} options={oneWordChoices.clueTime} format={(n) => `${n} seconds`} onChange={(n) => set("clueTime", n)} />
      </SettingRow>
      <SettingRow id="one-word-guess-time" icon={icons.guessTime} label="Guess time" hint="For the guesser">
        <NumberSelect id="one-word-guess-time" value={s.guessTime} options={oneWordChoices.guessTime} format={(n) => `${n} seconds`} onChange={(n) => set("guessTime", n)} />
      </SettingRow>
    </SetupSheet>
  );
}
