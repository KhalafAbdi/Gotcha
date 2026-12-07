import { useEffect, useRef, useState } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { defaultPairSettings, pairChoices, pairLockMs, pairRules, type PairSettings, type PairSymbol, type PairView } from "../../../shared/play/pair.ts";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores, seconds, useReaction } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import { pairArt } from "./symbols";
import "./pair.css";

function PairSetup({ game, initial, players, onClose, onStart }: SetupProps<PairSettings>) {
  const [s, setS] = useState<PairSettings>(() => pairRules.cleanSettings(initial ?? defaultPairSettings));
  return (
    <SetupSheet
      game={game}
      blurb="One symbol on your card is also on the middle card. Tap it before anyone finds theirs."
      players={players}
      minPlayers={pairRules.minPlayers}
      maxPlayers={pairRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultPairSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="pair-target" icon="M5 21V4h12l-2 4 2 4H7" label="First to" hint="A point for each round you win">
        <NumberSelect id="pair-target" value={s.target} options={pairChoices.target} format={(n) => `${n} points`} onChange={(target) => setS({ target })} />
      </SettingRow>
    </SetupSheet>
  );
}

/** One symbol, drawn. */
function PairIcon({ k }: { k: number }) {
  const art = pairArt[k] ?? pairArt[0];
  const paint = art.line ? { fill: "none", stroke: art.color, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : { fill: art.color };
  return (
    <svg viewBox="0 0 24 24" className="pair-svg" aria-hidden="true">
      {art.d.map((d, i) => (
        // The sun’s rays are lines on a filled sun.
        <path key={i} d={d} {...(art.line || (k === 0 && i === 0) ? { fill: "none", stroke: art.color, strokeWidth: 2.4, strokeLinecap: "round" } : paint)} />
      ))}
      {art.circles?.map(([cx, cy, r], i) => <circle key={`c${i}`} cx={cx} cy={cy} r={r} {...paint} />)}
    </svg>
  );
}

// One in the middle, seven round it.
const slots: [number, number][] = [[50, 50], ...Array.from({ length: 7 }, (_, i): [number, number] => {
  const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
  return [50 + Math.cos(a) * 33, 50 + Math.sin(a) * 33];
})];

function Card({ symbols, label, mine, locked, marks, onTap }: { symbols: PairSymbol[]; label: string; mine?: boolean; locked?: boolean; marks: Map<number, string>; onTap?: (k: number) => void }) {
  return (
    <div className={`pair-card${mine ? " pair-card-mine" : ""}${locked ? " pair-locked race-shake" : ""}`} role="group" aria-label={label}>
      {symbols.map((sym, i) => {
        const [x, y] = slots[i] ?? [50, 50];
        const mark = marks.get(sym.k);
        const style = { left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) rotate(${sym.r}deg) scale(${sym.s})` };
        return onTap ? (
          <button
            key={sym.k}
            type="button"
            className={`pair-sym${mark ? ` pair-${mark}` : ""}`}
            style={style}
            aria-label={pairArt[sym.k]?.name}
            onPointerDown={(e) => {
              e.preventDefault();
              onTap(sym.k);
            }}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onTap(sym.k)}
          >
            <PairIcon k={sym.k} />
          </button>
        ) : (
          <span key={sym.k} className={`pair-sym${mark ? ` pair-${mark}` : ""}`} style={style} role="img" aria-label={pairArt[sym.k]?.name}>
            <PairIcon k={sym.k} />
          </span>
        );
      })}
    </div>
  );
}

const away = { name: "?", color: "#6f6a82" };

function PairGame({ game, room, view, play, me, host }: PlayProps<PairView>) {
  const left = useSecondsLeft(play.phaseEndsAt, room.serverNow);
  const live = play.phase === "live";
  const elapsed = useReaction(live ? play.roundKey : null);
  const [lock, setLock] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const lockTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(lockTimer.current), []);

  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string) => byId.get(id) ?? { id, connected: false, ...away };
  const s = play.settings;
  const locked = lock === play.roundKey;
  const claimed = play.claimed || picked === play.roundKey;
  const middleKeys = new Set(play.middle.map((m) => m.k));

  function tap(k: number) {
    if (!live || locked || claimed) return;
    room.send({ t: "move", move: { t: "tap", round: play.roundKey, k, ms: elapsed() } });
    if (middleKeys.has(k)) setPicked(play.roundKey);
    else {
      setLock(play.roundKey);
      window.clearTimeout(lockTimer.current);
      lockTimer.current = window.setTimeout(() => setLock(null), pairLockMs);
    }
  }

  const r = play.result;
  const middleMarks = new Map<number, string>();
  const myMarks = new Map<number, string>();
  if (play.phase === "found") {
    if (play.myMatch !== null && play.myMatch !== r?.k) {
      middleMarks.set(play.myMatch, "yours");
      myMarks.set(play.myMatch, "yours");
    }
    if (r?.k != null) middleMarks.set(r.k, "won");
    if (r?.k != null && r.by === me) myMarks.set(r.k, "won");
  }

  const chip =
    play.phase === "found" && r
      ? r.by === null
        ? { cls: "race-chip-quiet", text: "Nobody found theirs" }
        : r.by === me
          ? { cls: "race-chip-good", text: `You, ${seconds(r.ms ?? 0)}` }
          : { cls: "race-chip-plain", text: `${info(r.by).name} got the ${pairArt[r.k ?? 0]?.name.toLowerCase()} in ${seconds(r.ms ?? 0)}` }
      : live && locked
        ? { cls: "race-chip-bad", text: "Wrong, 1 s" }
        : live && claimed
          ? { cls: "race-chip-quiet", text: "Got it. Checking the others" }
          : null;

  const title = play.phase === "over" ? "Game over" : play.phase === "ready" ? "Get ready" : `Round ${play.round}`;
  const rows = play.players.map((p) => ({ id: p.id, score: p.score, left: p.left, note: p.average !== null ? `average ${seconds(p.average)}` : undefined, hot: play.phase === "found" && r?.by === p.id }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const watching = !play.card;

  return (
    <div className={`game pair${watching ? " pair-watching" : ""}`}>
      <GameBar game={game} title={title} line={`First to ${s.target}`} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage" aria-label="Cards">
          <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
          {play.phase === "ready" ? (
            <div className="pair-count">
              <span key={left}>{Math.max(1, left)}</span>
              <p>One symbol on your card is also on the middle card</p>
            </div>
          ) : (
            <div className="pair-cards">
              <div className="pair-col">
                <span className="pair-label">Middle card</span>
                <Card symbols={play.middle} label="Middle card" marks={middleMarks} />
              </div>
              {play.card ? (
                <div className="pair-col">
                  <span className="pair-label">Your card</span>
                  <Card symbols={play.card} label="Your card" mine locked={locked && live} marks={myMarks} onTap={tap} />
                </div>
              ) : null}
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
          kicker={`First to ${s.target} · ${play.round} ${play.round === 1 ? "round" : "rounds"}`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "pair", settings: view.playSettings.pair ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: PairSetup, Play: PairGame };
