import { useState } from "react";
import { defaultDialSettings, dialChoices, dialRules, type DialSettings } from "../../../shared/play/dial.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";

const icons = {
  goal: "M6 21V4M6 4h11l-2 4 2 4H6",
  clue: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  dial: "M3 17a9 9 0 0 1 18 0M12 17l4-6M3 17h18",
};

const seconds = (n: number) => (n ? `${n} seconds` : "No limit");

export function DialSetup({ game, initial, players, onClose, onStart }: SetupProps<DialSettings>) {
  const [s, setS] = useState<DialSettings>(initial ?? defaultDialSettings);
  const set = <K extends keyof DialSettings>(key: K, value: DialSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));

  return (
    <SetupSheet
      game={game}
      blurb="One player sees a secret spot on a scale and gives a clue. Their team turns the dial to find it."
      players={players}
      minPlayers={dialRules.minPlayers}
      maxPlayers={dialRules.maxPlayers}
      problem={dialRules.settingsProblem(s, players)}
      onReset={() => setS(defaultDialSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="dial-goal" icon={icons.goal} label="Points to win" hint={players > 0 && players < 4 ? "2 or 3 players play as one team" : "Two teams, first to get there wins"}>
        <NumberSelect id="dial-goal" value={s.goal} options={dialChoices.goal} onChange={(n) => set("goal", n)} />
      </SettingRow>
      <SettingRow id="dial-clue" icon={icons.clue} label="Clue time" hint="Out of time and the turn passes">
        <NumberSelect id="dial-clue" value={s.clueTime} options={dialChoices.clueTime} format={seconds} onChange={(n) => set("clueTime", n)} />
      </SettingRow>
      <SettingRow id="dial-time" icon={icons.dial} label="Dial time" hint="Out of time and the dial locks">
        <NumberSelect id="dial-time" value={s.dialTime} options={dialChoices.dialTime} format={seconds} onChange={(n) => set("dialTime", n)} />
      </SettingRow>
    </SetupSheet>
  );
}
