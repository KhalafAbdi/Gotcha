import { useState } from "react";
import { defaultPunchlineSettings, parseCustomPrompts, punchlineChoices, punchlineSettingsProblem, promptsNeeded, type LastRound, type PunchlineSettings } from "../../../shared/play/punchline.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";
import "./punchline.css";

const icons = {
  time: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  rounds: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  last: "M6 21V4M6 4h11l-2 4 2 4H6",
};

export function PunchlineSetup({ game, initial, players, onClose, onStart }: SetupProps<PunchlineSettings>) {
  const [s, setS] = useState<PunchlineSettings>({ ...defaultPunchlineSettings, ...initial });
  const set = <K extends keyof PunchlineSettings>(key: K, value: PunchlineSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const custom = parseCustomPrompts(s.customPrompts).length;
  const need = promptsNeeded(s, Math.max(players, 3));

  return (
    <SetupSheet
      game={game}
      blurb="Two people answer each prompt on their own device. Everyone else votes for the funnier one."
      players={players}
      minPlayers={3}
      maxPlayers={10}
      problem={punchlineSettingsProblem(s, players)}
      onReset={() => setS(defaultPunchlineSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="pl-rounds" icon={icons.rounds} label="Rounds" hint="Everyone answers two prompts a round">
        <NumberSelect id="pl-rounds" value={s.rounds} options={punchlineChoices.rounds} onChange={(n) => set("rounds", n)} />
      </SettingRow>
      <SettingRow id="pl-time" icon={icons.time} label="Answer time">
        <NumberSelect id="pl-time" value={s.answerTime} options={punchlineChoices.answerTime} format={(n) => `${n} seconds`} onChange={(n) => set("answerTime", n)} />
      </SettingRow>
      <SettingRow id="pl-last" icon={icons.last} label="Last round" hint={s.lastRound === "final" ? "Everyone answers one prompt, votes for a favourite" : "Points count double"}>
        <select id="pl-last" className="select" value={s.lastRound} onChange={(e) => set("lastRound", e.target.value as LastRound)}>
          <option value="double">Double points</option>
          <option value="final">One prompt for all</option>
        </select>
      </SettingRow>

      <div className="custom pl-custom">
        <div className="custom-head">
          <label htmlFor="pl-custom" className="setting-label">
            Custom prompts
            <span className="setting-hint">{custom ? `${custom} ${custom === 1 ? "prompt" : "prompts"}` : "Inside jokes, the office, one per line"}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={s.customOnly} onChange={(e) => set("customOnly", e.target.checked)} />
            Custom prompts only
          </label>
        </div>
        <textarea
          id="pl-custom"
          className="textarea"
          rows={4}
          value={s.customPrompts}
          onChange={(e) => set("customPrompts", e.target.value)}
          placeholder={`e.g. What Dan’s plant really thinks of us\nOne per line. ${need} for custom prompts only`}
        />
      </div>
    </SetupSheet>
  );
}
