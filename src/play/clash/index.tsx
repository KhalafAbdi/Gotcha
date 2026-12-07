import { useEffect, useRef, useState } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import {
  clashChoices,
  clashColors,
  clashFreezeMs,
  clashRules,
  defaultClashSettings,
  type ClashColor,
  type ClashPrompt,
  type ClashRule,
  type ClashSettings,
  type ClashShape,
  type ClashView,
} from "../../../shared/play/clash.ts";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores, seconds, useReaction } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./clash.css";

const icons = {
  rounds: "M4 6h16M4 12h16M4 18h10",
  flips: "M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
};

function ClashSetup({ game, initial, players, onClose, onStart }: SetupProps<ClashSettings>) {
  const [s, setS] = useState<ClashSettings>(() => clashRules.cleanSettings(initial ?? defaultClashSettings));
  return (
    <SetupSheet
      game={game}
      blurb="A colour word flashes up in a different colour. Tap the colour it’s written in, not what it says. First right tap wins."
      players={players}
      minPlayers={clashRules.minPlayers}
      maxPlayers={clashRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultClashSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="clash-rounds" icon={icons.rounds} label="Rounds" hint="A point for each first right tap">
        <NumberSelect id="clash-rounds" value={s.rounds} options={clashChoices.rounds} format={(n) => `${n} rounds`} onChange={(rounds) => setS({ ...s, rounds })} />
      </SettingRow>
      <SettingRow id="clash-flips" icon={icons.flips} label="Rule flips" hint="Every 5 rounds: tap the word, then the shape’s colour">
        <select id="clash-flips" className="select" value={s.flips ? "on" : "off"} onChange={(e) => setS({ ...s, flips: e.target.value === "on" })}>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
      </SettingRow>
    </SetupSheet>
  );
}

const names: Record<ClashColor, string> = { yellow: "Yellow", blue: "Blue", pink: "Pink", purple: "Purple" };
const ruleText: Record<ClashRule, string> = { ink: "Tap the colour, not the word", word: "Tap the word, not the colour", shape: "Tap the shape’s colour" };
/** A worked example for each rule, shown while it’s announced. */
const examples: Record<ClashRule, { prompt: ClashPrompt; tap: ClashColor }> = {
  ink: { prompt: { word: "pink", ink: "blue", shape: null }, tap: "blue" },
  word: { prompt: { word: "pink", ink: "blue", shape: null }, tap: "pink" },
  shape: { prompt: { word: "purple", ink: "yellow", shape: "circle" }, tap: "yellow" },
};

const shapePaths: Record<ClashShape, string> = {
  circle: "M50 4a46 46 0 1 0 0.01 0z",
  square: "M8 8h84v84H8z",
  diamond: "M50 2L98 50 50 98 2 50z",
  hexagon: "M27 6h46l25 44-25 44H27L2 50z",
};

/** The word, in its ink, or inside a coloured shape. */
function Prompt({ p, small = false }: { p: ClashPrompt; small?: boolean }) {
  if (p.shape) {
    return (
      <span className={`clash-shape${small ? " clash-small" : ""}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d={shapePaths[p.shape]} className={`clash-fill-${p.ink}`} />
        </svg>
        <span className="clash-shape-word" aria-hidden="true">{names[p.word].toUpperCase()}</span>
        <span className="sr-only">{`${names[p.word]} written on a ${names[p.ink].toLowerCase()} ${p.shape}`}</span>
      </span>
    );
  }
  return (
    <span className={`clash-word clash-ink-${p.ink}${small ? " clash-small" : ""}`} aria-label={`${names[p.word]} written in ${names[p.ink].toLowerCase()}`}>
      {names[p.word].toUpperCase()}
    </span>
  );
}

const away = { name: "?", color: "#6f6a82" };

function ClashGame({ game, room, view, play, me, host }: PlayProps<ClashView>) {
  const left = useSecondsLeft(play.phaseEndsAt, room.serverNow);
  const live = play.phase === "live";
  const elapsed = useReaction(live ? play.roundKey : null);
  const [miss, setMiss] = useState<{ c: ClashColor; key: string } | null>(null);
  const [picked, setPicked] = useState<{ c: ClashColor; key: string } | null>(null);
  const missTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(missTimer.current), []);

  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string) => byId.get(id) ?? { id, connected: false, ...away };
  const s = play.settings;
  const frozen = miss?.key === play.roundKey;
  const mine = picked?.key === play.roundKey ? picked.c : null;
  const claimed = play.claimed || mine !== null;
  const r = play.result;

  function tap(c: ClashColor) {
    if (!live || !play.seated || frozen || claimed || !play.prompt) return;
    const ms = elapsed();
    room.send({ t: "move", move: { t: "tap", round: play.roundKey, c, ms } });
    const right = play.rule === "word" ? play.prompt.word : play.prompt.ink;
    if (c === right) setPicked({ c, key: play.roundKey });
    else {
      setMiss({ c, key: play.roundKey });
      window.clearTimeout(missTimer.current);
      missTimer.current = window.setTimeout(() => setMiss(null), clashFreezeMs);
    }
  }

  // Keys 1–4 tap the buttons, for anyone playing on a laptop.
  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = ["1", "2", "3", "4"].indexOf(e.key);
      if (i < 0 || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      tapRef.current(clashColors[i]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chip =
    play.phase === "shown" && r
      ? r.by === null
        ? { cls: "race-chip-quiet", text: `Nobody got it. It was ${names[r.answer].toLowerCase()}` }
        : r.by === me
          ? { cls: "race-chip-good", text: `You, ${seconds(r.ms ?? 0)}` }
          : { cls: "race-chip-plain", text: `${info(r.by).name}, ${seconds(r.ms ?? 0)}` }
      : live && frozen
        ? { cls: "race-chip-bad", text: "Wrong, 1 s" }
        : live && claimed
          ? { cls: "race-chip-quiet", text: "Got it. Checking the others" }
          : null;

  const title = play.phase === "over" ? "Game over" : play.phase === "rule" ? (play.flipped ? "New rule" : "Get ready") : `Round ${play.round} of ${s.rounds}`;
  const line = `${s.rounds} rounds · rule flips ${s.flips ? "on" : "off"}`;
  const rows = play.players.map((p) => ({ id: p.id, score: p.score, left: p.left, note: p.best !== null ? `best ${seconds(p.best)}` : undefined, hot: play.phase === "shown" && r?.by === p.id }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const fastest = play.players.filter((p) => p.best !== null).sort((a, b) => (a.best ?? 0) - (b.best ?? 0))[0];
  const watching = !play.seated;
  const ex = examples[play.rule];
  const answer = play.phase === "shown" ? (r?.answer ?? null) : null;

  return (
    <div className={`game clash${watching ? " clash-watching" : ""}`}>
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage" aria-label="Clash">
          <div className={`clash-rule clash-rule-${play.rule}`} key={play.rule}>
            {play.phase === "rule" ? <span className="clash-rule-kicker">{play.flipped ? "New rule" : "The rule"}</span> : null}
            <span className="clash-rule-text">{ruleText[play.rule]}</span>
          </div>
          <div className="clash-prompt" aria-live="polite">
            {play.phase === "rule" ? (
              <div className="clash-example">
                <Prompt p={ex.prompt} small />
                <span className="clash-example-arrow" aria-hidden="true">
                  →
                </span>
                <span className="clash-example-tap">
                  tap <strong className={`clash-ink-${ex.tap}`}>{names[ex.tap]}</strong>
                </span>
                <span className="clash-count" key={left}>
                  {Math.max(1, left)}
                </span>
              </div>
            ) : play.prompt ? (
              <div className={`clash-show${play.phase === "shown" ? " clash-done" : ""}`} key={play.roundKey}>
                <Prompt p={play.prompt} />
              </div>
            ) : null}
          </div>
          <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
          {watching ? (
            <p className="clash-watch">Everyone taps on their own device</p>
          ) : (
            <div className={`clash-pad${frozen ? " clash-frozen race-shake" : ""}`} role="group" aria-label="Colours">
              {clashColors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  className={`clash-btn clash-bg-${c}${answer === c ? " clash-hit" : ""}${answer && answer !== c ? " clash-dim" : ""}${frozen && miss?.c === c ? " clash-miss" : ""}${live && mine === c ? " clash-picked" : ""}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    tap(c);
                  }}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && tap(c)}
                  disabled={!live}
                  aria-label={names[c]}
                >
                  <span className="clash-btn-name">{names[c]}</span>
                  <span className="clash-key" aria-hidden="true">
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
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
          kicker={fastest ? `Fastest tap: ${fastest.id === me ? "you" : info(fastest.id).name}, ${seconds(fastest.best ?? 0)}` : `${s.rounds} rounds`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "clash", settings: view.playSettings.clash ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: ClashSetup, Play: ClashGame };
