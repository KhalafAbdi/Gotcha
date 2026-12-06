import { useState } from "react";
import { chainChoices, chainRules, cleanChainSettings, defaultChainSettings, type ChainSettings } from "../../../shared/play/chain.ts";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import type { SetupProps } from "../types";

const icons = {
  start: "M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4",
  steps: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  write: "M4 6h16M4 12h10M4 18h7",
  draw: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  describe: "M4 5h16v11H9l-5 4V5z",
  likes: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
};

const seconds = (n: number) => `${n} seconds`;

export function ChainSetup({ game, initial, players, onClose, onStart }: SetupProps<ChainSettings>) {
  const [s, setS] = useState<ChainSettings>(() => cleanChainSettings(initial ?? defaultChainSettings));
  const set = <K extends keyof ChainSettings>(key: K, value: ChainSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const pages = s.steps === 0 ? Math.max(players, chainRules.minPlayers) : s.steps;

  return (
    <SetupSheet
      game={game}
      blurb="Write a line, draw what you get, describe what you see. Then read every chain out loud."
      players={players}
      minPlayers={chainRules.minPlayers}
      maxPlayers={chainRules.maxPlayers}
      problem={chainRules.settingsProblem(s, players)}
      onReset={() => setS(defaultChainSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="chain-start" icon={icons.start} label="First line" hint={s.start === "write" ? "Everyone writes their own" : "Each book starts on a random one"}>
        <select id="chain-start" className="select" value={s.start} onChange={(e) => set("start", e.target.value as ChainSettings["start"])}>
          <option value="write">Write your own</option>
          <option value="random">Random</option>
        </select>
      </SettingRow>
      <SettingRow id="chain-steps" icon={icons.steps} label="Chain length" hint={s.steps === 0 ? `Everyone adds a page to every book: ${pages} pages` : "Pages each book gets"}>
        <NumberSelect id="chain-steps" value={s.steps} options={chainChoices.steps} format={(n) => (n === 0 ? "Once round" : `${n} pages`)} onChange={(n) => set("steps", n)} />
      </SettingRow>
      {s.start === "write" ? (
        <SettingRow id="chain-write" icon={icons.write} label="Write time">
          <NumberSelect id="chain-write" value={s.writeTime} options={chainChoices.writeTime} format={seconds} onChange={(n) => set("writeTime", n)} />
        </SettingRow>
      ) : null}
      <SettingRow id="chain-draw" icon={icons.draw} label="Draw time">
        <NumberSelect id="chain-draw" value={s.drawTime} options={chainChoices.drawTime} format={seconds} onChange={(n) => set("drawTime", n)} />
      </SettingRow>
      <SettingRow id="chain-describe" icon={icons.describe} label="Describe time">
        <NumberSelect id="chain-describe" value={s.describeTime} options={chainChoices.describeTime} format={seconds} onChange={(n) => set("describeTime", n)} />
      </SettingRow>
      <SettingRow id="chain-likes" icon={icons.likes} label="Likes" hint={s.likes ? "Most liked pages win" : "No likes, no winner"}>
        <select id="chain-likes" className="select" value={s.likes ? "on" : "off"} onChange={(e) => set("likes", e.target.value === "on")}>
          <option value="on">Count them</option>
          <option value="off">Off</option>
        </select>
      </SettingRow>
    </SetupSheet>
  );
}
