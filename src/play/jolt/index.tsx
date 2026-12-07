import { useEffect, useRef, useState } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { defaultJoltSettings, joltChoices, joltRules, type JoltSettings, type JoltView } from "../../../shared/play/jolt.ts";
import { Avatar } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores, useReaction } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./jolt.css";

const icons = {
  rounds: "M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0zM12 8v4l3 2",
  fakes: "M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
};

function JoltSetup({ game, initial, players, onClose, onStart }: SetupProps<JoltSettings>) {
  const [s, setS] = useState<JoltSettings>(() => joltRules.cleanSettings(initial ?? defaultJoltSettings));
  return (
    <SetupSheet
      game={game}
      blurb="Wait for the screen to turn lime and say “Now”, then tap faster than everyone else. Don’t fall for the fakes."
      players={players}
      minPlayers={joltRules.minPlayers}
      maxPlayers={joltRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultJoltSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="jolt-rounds" icon={icons.rounds} label="Rounds" hint="5, 3, 2 and 1 points by place">
        <NumberSelect id="jolt-rounds" value={s.rounds} options={joltChoices.rounds} format={(n) => `${n} rounds`} onChange={(rounds) => setS({ ...s, rounds })} />
      </SettingRow>
      <SettingRow id="jolt-fakes" icon={icons.fakes} label="Fakes" hint="Lookalike flashes from round 2">
        <select id="jolt-fakes" className="select" value={s.fakes ? "on" : "off"} onChange={(e) => setS({ ...s, fakes: e.target.value === "on" })}>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
      </SettingRow>
    </SetupSheet>
  );
}

const away = { name: "?", color: "#6f6a82" };

function JoltGame({ game, room, view, play, me, host }: PlayProps<JoltView>) {
  const left = useSecondsLeft(play.phaseEndsAt, room.serverNow);
  const elapsed = useReaction(play.phase === "now" ? play.roundKey : null);
  const [mine, setMine] = useState<{ key: string; ms: number | null } | null>(null);

  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string) => byId.get(id) ?? { id, connected: false, ...away };
  const nameOf = (id: string) => (id === me ? "You" : info(id).name);
  const s = play.settings;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const myTap = mine?.key === play.roundKey ? mine : null;
  const early = play.early || (myTap !== null && myTap.ms === null);
  const done = early || play.tapped || myTap !== null;

  function tap() {
    if (!seated || done) return;
    if (play.phase === "now") {
      const ms = elapsed();
      room.send({ t: "move", move: { t: "tap", round: play.roundKey, ms } });
      setMine({ key: play.roundKey, ms });
    } else if (play.phase === "wait") {
      room.send({ t: "move", move: { t: "tap", round: play.roundKey, ms: null } });
      setMine({ key: play.roundKey, ms: null });
    }
  }

  // Space or Enter taps too, for anyone playing on a laptop.
  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        tapRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const times = play.times;
  const winner = times.find((t) => t.points > 0 && t.ms !== null);
  const mineTime = times.find((t) => t.id === me);

  let pad: { cls: string; word: string; hint: string };
  if (play.phase === "ready") pad = { cls: "jolt-wait", word: String(Math.max(1, left)), hint: "Tap when it turns lime and says “Now”" };
  else if ((play.phase === "wait" || play.phase === "now") && early) pad = { cls: "jolt-soon", word: "Too soon", hint: "You sit this round out" };
  else if (play.phase === "wait") pad = play.fake === "pink" ? { cls: "jolt-pink", word: "Now", hint: "" } : play.fake === "lime" ? { cls: "jolt-now jolt-small", word: "Not yet", hint: "" } : { cls: "jolt-wait jolt-small", word: "Wait", hint: seated ? "Hold still" : "" };
  else if (play.phase === "now" && myTap?.ms != null) pad = { cls: "jolt-done", word: `${myTap.ms} ms`, hint: "Waiting for the rest" };
  else if (play.phase === "now") pad = { cls: "jolt-now", word: "Now", hint: seated ? "Tap" : `${play.tappedCount} tapped` };
  else pad = { cls: "", word: "", hint: "" };

  const title =
    play.phase === "over"
      ? "Game over"
      : play.phase === "ready"
        ? "Get ready"
        : play.phase === "result"
          ? winner
            ? `${nameOf(winner.id)} ${winner.id === me ? "were" : "was"} fastest`
            : "Nobody tapped in time"
          : `Round ${play.round} of ${s.rounds}`;
  const line = `${s.rounds} rounds · fakes ${s.fakes ? "on" : "off"}`;
  const max = Math.max(...times.map((t) => t.ms ?? 0), 1);
  const rows = play.players.map((p) => ({ id: p.id, score: p.score, left: p.left, note: p.best !== null ? `best ${p.best} ms` : undefined, hot: play.phase === "result" && times.some((t) => t.id === p.id && t.points > 0) }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const fastest = play.players.filter((p) => p.best !== null).sort((a, b) => (a.best ?? 0) - (b.best ?? 0))[0];

  return (
    <div className="game jolt">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage" aria-label="Jolt">
          {play.phase === "result" || play.phase === "over" ? (
            <div className="jolt-result">
              {mineTime ? (
                <p className="jolt-you">
                  {mineTime.ms !== null ? `${mineTime.ms} ms` : mineTime.early ? "Too soon" : "No tap"}
                  <span>{mineTime.points ? `+${mineTime.points}` : "+0"}</span>
                </p>
              ) : null}
              <ol className="jolt-bars" aria-label="This round">
                {times.map((t) => (
                  <li key={t.id} className={`jolt-bar${t.id === me ? " jolt-bar-you" : ""}${t.points && t === winner ? " jolt-bar-first" : ""}`}>
                    <Avatar player={info(t.id)} size={30} />
                    <span className="jolt-bar-name">{nameOf(t.id)}</span>
                    <span className="jolt-bar-track">
                      <span className="jolt-bar-fill" style={{ width: t.ms !== null ? `${Math.max(4, (t.ms / max) * 100)}%` : "0%" }} />
                    </span>
                    <span className="jolt-bar-ms">{t.ms !== null ? `${t.ms} ms` : t.early ? "too soon" : "no tap"}</span>
                    <span className="jolt-bar-pts">{t.points ? `+${t.points}` : ""}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <button
              type="button"
              className={`jolt-pad ${pad.cls}`}
              onPointerDown={(e) => {
                e.preventDefault();
                tap();
              }}
              disabled={!seated}
              aria-label={pad.word}
            >
              <span className="jolt-word" key={pad.word}>
                {pad.word}
              </span>
              {pad.hint ? <span className="jolt-hint">{pad.hint}</span> : null}
            </button>
          )}
        </section>
        <aside className="race-side">
          <span className="race-side-head">Scores</span>
          <RaceScores rows={rows} info={info} me={me} />
        </aside>
      </div>
      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={fastest ? `Fastest tap: ${fastest.id === me ? "you" : info(fastest.id).name}, ${fastest.best} ms` : `${s.rounds} rounds`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "jolt", settings: view.playSettings.jolt ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: JoltSetup, Play: JoltGame };
