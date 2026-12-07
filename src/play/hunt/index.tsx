import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { defaultHuntSettings, huntAnswer, huntChoices, huntFreezeMs, huntOps, huntRules, huntSymbols, type HuntOp, type HuntSettings, type HuntView } from "../../../shared/play/hunt.ts";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores, seconds, useReaction } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./hunt.css";

const icons = {
  size: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  calls: "M4 6h16M4 12h16M4 18h10",
  maths: "M12 5v14M5 12h14",
};

const opNames: Record<HuntOp, string> = { add: "Addition", sub: "Subtraction", mul: "Multiplication", div: "Division" };
const examples: Record<HuntOp, string> = { add: "7 + 38", sub: "50 − 8", mul: "6 × 7", div: "84 ÷ 2" };

function HuntSetup({ game, initial, players, onClose, onStart }: SetupProps<HuntSettings>) {
  const [s, setS] = useState<HuntSettings>(() => huntRules.cleanSettings(initial ?? defaultHuntSettings));
  const on = huntOps.filter((op) => s[op]);
  const mathsHint = on.length ? `The last third of the calls are maths, like ${examples[on[on.length - 1]]}` : "All off: plain numbers only";
  return (
    <SetupSheet
      game={game}
      blurb="A number is called and everyone hunts for it on their own shuffled board. First tap wins."
      players={players}
      minPlayers={huntRules.minPlayers}
      maxPlayers={huntRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultHuntSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="hunt-size" icon={icons.size} label="Board" hint="Fewer numbers, faster finds">
        <NumberSelect id="hunt-size" value={s.size} options={huntChoices.size} format={(n) => `1–${n}`} onChange={(size) => setS({ ...s, size })} />
      </SettingRow>
      <SettingRow id="hunt-calls" icon={icons.calls} label="Calls" hint="A point for each number you find first">
        <NumberSelect id="hunt-calls" value={s.calls} options={huntChoices.calls} format={(n) => `${n} calls`} onChange={(calls) => setS({ ...s, calls })} />
      </SettingRow>
      <SettingRow id="hunt-maths" icon={icons.maths} label="Maths" hint={mathsHint}>
        <div id="hunt-maths" className="hunt-ops" role="group" aria-label="Kinds of maths call">
          {huntOps.map((op) => (
            <button key={op} type="button" className="hunt-op" aria-label={opNames[op]} aria-pressed={s[op]} onClick={() => setS({ ...s, [op]: !s[op] })}>
              {huntSymbols[op]}
            </button>
          ))}
        </div>
      </SettingRow>
    </SetupSheet>
  );
}

const away = { name: "?", color: "#6f6a82" };

function HuntGame({ game, room, view, play, me, host }: PlayProps<HuntView>) {
  const left = useSecondsLeft(play.phaseEndsAt, room.serverNow);
  const live = play.phase === "live";
  const elapsed = useReaction(live ? play.callKey : null);
  const [miss, setMiss] = useState<{ n: number; key: string } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const missTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(missTimer.current), []);

  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string) => byId.get(id) ?? { id, connected: false, ...away };
  const s = play.settings;
  const answer = live ? huntAnswer(play.text) : (play.result?.n ?? 0);
  const frozen = miss?.key === play.callKey;
  const claimed = play.claimed || picked === play.callKey;

  function tap(n: number) {
    if (!live || frozen || claimed) return;
    const ms = elapsed();
    room.send({ t: "move", move: { t: "tap", call: play.callKey, n, ms } });
    if (n === answer) setPicked(play.callKey);
    else {
      setMiss({ n, key: play.callKey });
      window.clearTimeout(missTimer.current);
      missTimer.current = window.setTimeout(() => setMiss(null), huntFreezeMs);
    }
  }

  const r = play.result;
  const chip =
    play.phase === "found" && r
      ? r.by === null
        ? { cls: "race-chip-quiet", text: `Nobody found ${r.n}` }
        : r.by === me
          ? { cls: "race-chip-good", text: `You, ${seconds(r.ms ?? 0)}` }
          : { cls: "race-chip-plain", text: `${info(r.by).name} got ${r.n} in ${seconds(r.ms ?? 0)}` }
      : live && frozen
        ? { cls: "race-chip-bad", text: "Wrong, 1 s" }
        : live && claimed
          ? { cls: "race-chip-quiet", text: "Got it. Checking the others" }
          : null;

  const title = play.phase === "over" ? "Game over" : play.phase === "ready" ? "Get ready" : `Call ${play.call} of ${s.calls}`;
  const line = `${s.calls} calls${play.mathsFrom ? ` · maths from call ${play.mathsFrom}` : ""}`;
  const rows = play.players.map((p) => ({ id: p.id, score: p.score, left: p.left, note: p.best !== null ? `best ${seconds(p.best)}` : undefined, hot: play.phase === "found" && r?.by === p.id }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const fastest = play.players.filter((p) => p.best !== null).sort((a, b) => (a.best ?? 0) - (b.best ?? 0))[0];
  const watching = !play.board;

  return (
    <div className={`game hunt${watching ? " hunt-watching" : ""}`}>
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage" aria-label="The call">
          <div className="hunt-call" aria-live="polite">
            {play.phase === "ready" ? (
              <>
                <span className="hunt-find">Find the number first</span>
                <span className="hunt-text hunt-count" key={left}>
                  {Math.max(1, left)}
                </span>
              </>
            ) : play.text ? (
              <>
                <span className="hunt-find">{play.maths ? "Work it out" : "Find"}</span>
                <span className={`hunt-text${play.maths ? " hunt-sum" : ""}`} key={play.callKey}>
                  {play.text}
                </span>
              </>
            ) : null}
          </div>
          <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
          {play.board ? (
            <div className="hunt-frame">
              <div className={`hunt-board${frozen ? " hunt-frozen race-shake" : ""}${play.phase === "ready" ? " hunt-hidden" : ""}`} role="grid" aria-label="Your numbers" style={{ "--cols": Math.round(Math.sqrt(s.size)) } as CSSProperties}>
                {play.board.map((n, i) =>
                  n === 0 ? (
                    <span key={`gone-${i}`} className="hunt-cell hunt-gone" />
                  ) : (
                    <button
                      key={n}
                      type="button"
                      className={`hunt-cell${play.phase === "found" && r?.n === n ? " hunt-hit" : ""}${frozen && miss?.n === n ? " hunt-miss" : ""}${live && claimed && n === answer ? " hunt-picked" : ""}`}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        tap(n);
                      }}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && tap(n)}
                      disabled={!live}
                    >
                      {play.phase === "ready" ? "" : n}
                    </button>
                  ),
                )}
              </div>
            </div>
          ) : (
            <p className="hunt-watch">Everyone hunts on their own device</p>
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
          kicker={fastest ? `Fastest find: ${fastest.id === me ? "you" : info(fastest.id).name}, ${seconds(fastest.best ?? 0)}` : `${s.calls} calls`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "hunt", settings: view.playSettings.hunt ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: HuntSetup, Play: HuntGame };
