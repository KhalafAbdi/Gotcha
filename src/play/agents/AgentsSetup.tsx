import { useState } from "react";
import { agentsChoices, agentsRules, defaultAgentsSettings, type AgentsSettings } from "../../../shared/play/agents.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";

const icons = {
  rounds: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  clue: "M4 5h16v11H9l-5 4V5zM8 10h8",
  guess: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
};

const seconds = (n: number) => (n === 0 ? "Off" : n % 60 === 0 ? `${n / 60} min` : `${n} seconds`);

export function AgentsSetup({ game, initial, players, onClose, onStart }: SetupProps<AgentsSettings>) {
  const [s, setS] = useState<AgentsSettings>(() => agentsRules.cleanSettings(initial ?? defaultAgentsSettings));
  const set = <K extends keyof AgentsSettings>(key: K, value: AgentsSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));

  return (
    <SetupSheet
      game={game}
      blurb="Two teams, one grid. Spymasters give one-word clues, teams find their agents and dodge the trap."
      players={players}
      minPlayers={agentsRules.minPlayers}
      maxPlayers={agentsRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultAgentsSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="agents-rounds" icon={icons.rounds} label="Rounds" hint="A new grid each round">
        <NumberSelect id="agents-rounds" value={s.rounds} options={agentsChoices.rounds} onChange={(n) => set("rounds", n)} />
      </SettingRow>
      <SettingRow id="agents-clue" icon={icons.clue} label="Clue timer" hint="Out of time, the turn passes">
        <NumberSelect id="agents-clue" value={s.clueTime} options={agentsChoices.clueTime} format={seconds} onChange={(n) => set("clueTime", n)} />
      </SettingRow>
      <SettingRow id="agents-guess" icon={icons.guess} label="Guess timer" hint="Out of time, the turn ends">
        <NumberSelect id="agents-guess" value={s.guessTime} options={agentsChoices.guessTime} format={seconds} onChange={(n) => set("guessTime", n)} />
      </SettingRow>
    </SetupSheet>
  );
}
