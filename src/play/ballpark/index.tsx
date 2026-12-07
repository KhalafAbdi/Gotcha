import { useEffect, useState, type ReactNode } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import type { BallparkView } from "../../../shared/play/ballpark.ts";
import {
  ballparkBetChoices,
  ballparkChoices,
  ballparkLateBets,
  ballparkMaxGuess,
  ballparkPoints,
  cleanBallparkSettings,
  defaultBallparkSettings,
  formatNumber,
  type BallparkBets,
  type BallparkSettings,
} from "../../../shared/play/ballpark-settings.ts";
import { Avatar, place, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./ballpark.css";

const icons = {
  count: "M4 6h16M4 12h16M4 18h10",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  bets: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
};

const betLabels: Record<BallparkBets, string> = { late: `Last ${ballparkLateBets}`, all: "Every question", off: "Off" };

function BallparkSetup({ game, initial, players, onClose, onStart }: SetupProps<BallparkSettings>) {
  const [s, setS] = useState<BallparkSettings>(() => cleanBallparkSettings(initial ?? defaultBallparkSettings));
  return (
    <SetupSheet
      game={game}
      blurb="A question nobody knows the answer to. Everyone guesses a number, and the closest scores."
      players={players}
      minPlayers={2}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultBallparkSettings)}
      onStart={() => onStart(cleanBallparkSettings(s))}
      onClose={onClose}
    >
      <SettingRow id="ballpark-count" icon={icons.count} label="Questions" hint="How many in a game">
        <NumberSelect id="ballpark-count" value={s.questions} options={ballparkChoices.questions} onChange={(questions) => setS({ ...s, questions })} />
      </SettingRow>
      <SettingRow id="ballpark-time" icon={icons.time} label="Time to guess" hint="For each question">
        <NumberSelect id="ballpark-time" value={s.guessTime} options={ballparkChoices.guessTime} format={(n) => `${n} s`} onChange={(guessTime) => setS({ ...s, guessTime })} />
      </SettingRow>
      <SettingRow id="ballpark-bets" icon={icons.bets} label="Bonus bets" hint="Bet on whose guess is closest">
        <select id="ballpark-bets" className="select" value={s.bets} onChange={(e) => setS({ ...s, bets: cleanBallparkSettings({ bets: e.target.value }).bets })}>
          {ballparkBetChoices.map((b) => (
            <option key={b} value={b}>
              {betLabels[b]}
            </option>
          ))}
        </select>
      </SettingRow>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };
const maxDigits = String(ballparkMaxGuess).length;

/** A number pad: taps or the keyboard, then Lock in. */
function Pad({ year, onGuess }: { year: boolean; onGuess: (n: number) => void }) {
  const [digits, setDigits] = useState("");
  const add = (more: string) => setDigits((d) => (d === "0" ? "" : d).concat(more).slice(0, maxDigits).replace(/^0+(?=\d)/, ""));
  const back = () => setDigits((d) => d.slice(0, -1));
  const lock = () => digits && onGuess(Number(digits));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) add(e.key);
      else if (e.key === "Backspace") back();
      else if (e.key === "Enter") lock();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0"];
  return (
    <div className="ballpark-pad-wrap">
      <output className={`ballpark-display${digits ? "" : " ballpark-display-empty"}`} aria-live="polite">
        {digits ? formatNumber(Number(digits), year) : year ? "A year" : "Your guess"}
      </output>
      <div className="ballpark-pad" role="group" aria-label="Number pad">
        {keys.map((k) => (
          <button key={k} type="button" className="ballpark-key" onClick={() => add(k)} disabled={k === "000" && !digits}>
            {k}
          </button>
        ))}
        <button type="button" className="ballpark-key ballpark-key-back" onClick={back} disabled={!digits} aria-label="Delete">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5h11v14H9l-6-7zM12 9l5 6M17 9l-5 6" />
          </svg>
        </button>
      </div>
      <button type="button" className="btn btn-lime ballpark-lock" disabled={!digits} onClick={lock}>
        Lock in
      </button>
      <p className="ballpark-keys-hint">Type the number, Enter locks it in</p>
    </div>
  );
}

interface Mark {
  id: string;
  value: number;
}

/** Where values sit on the line: around the answer (or the middle guess), far-off ones pinned at the ends. */
function lineScale(values: number[], center: number, year: boolean) {
  const lo = year ? center - 150 : center > 0 ? center / 30 : 0;
  const hi = year ? center + 150 : center > 0 ? center * 30 : Math.max(10, ...values);
  const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
  const shown = values.map(clamp);
  let min = Math.min(...shown);
  let max = Math.max(...shown);
  if (max - min < 2) {
    min = Math.max(0, min - 1);
    max = min + 2;
  }
  const log = !year && min >= 0 && (max + 1) / (min + 1) > 8;
  const f = (v: number) => (log ? Math.log10(v + 1) : v);
  const at = (v: number) => 4 + (92 * (f(clamp(v)) - f(min))) / (f(max) - f(min));
  return { at, min: Math.min(...values), max: Math.max(...values), out: (v: number) => v < lo || v > hi, cutLo: Math.min(...values) < lo, cutHi: Math.max(...values) > hi };
}

function NumberLine({ marks, answer, year, info, me }: { marks: Mark[]; answer: number | null; year: boolean; info: (id: string) => PlayerInfo; me: string | null }) {
  if (!marks.length && answer === null) return null;
  const values = marks.map((m) => m.value);
  const sorted = [...values].sort((a, b) => a - b);
  const center = answer ?? sorted[Math.floor(sorted.length / 2)];
  const scale = lineScale(answer === null ? values : [...values, answer], center, year);
  // Close marks stack into lanes so every avatar shows.
  const lanes: number[] = [];
  const placed = [...marks]
    .sort((a, b) => a.value - b.value)
    .map((m) => {
      const x = scale.at(m.value);
      let lane = lanes.findIndex((last) => x - last >= 7);
      if (lane < 0) lane = lanes.length < 4 ? lanes.length : lanes.indexOf(Math.min(...lanes));
      lanes[lane] = x;
      return { ...m, x, lane };
    });
  const rows = Math.max(1, lanes.length);
  return (
    <div className="ballpark-line" style={{ height: 34 + rows * 30 + 28 }} aria-hidden="true">
      {answer !== null ? (
        <div className="ballpark-truth" style={{ left: `${scale.at(answer)}%` }}>
          {/* Shifted by its own width as far as the mark is along, so it never hangs off an end. */}
          <span className="ballpark-truth-tag" style={{ transform: `translateX(-${scale.at(answer)}%)` }}>
            {formatNumber(answer, year)}
          </span>
          <span className="ballpark-truth-stem" />
        </div>
      ) : null}
      {placed.map((m) => (
        <span
          key={m.id}
          className={`ballpark-mark${m.id === me ? " ballpark-mark-me" : ""}${scale.out(m.value) ? " ballpark-mark-out" : ""}`}
          style={{ left: `${m.x}%`, bottom: 28 + m.lane * 30 }}
          title={info(m.id).name}
        >
          <Avatar player={info(m.id)} size={28} />
        </span>
      ))}
      <span className="ballpark-axis" />
      <span className="ballpark-end ballpark-end-lo">
        {formatNumber(scale.min, year)}
        {scale.cutLo ? " …" : ""}
      </span>
      <span className="ballpark-end ballpark-end-hi">
        {scale.cutHi ? "… " : ""}
        {formatNumber(scale.max, year)}
      </span>
    </div>
  );
}

/** Everyone else’s guesses to bet on: tap one, or press its number. */
function BetPicks({ options, info, fmt, onBet }: { options: { id: string; guess: number }[]; info: (id: string) => PlayerInfo; fmt: (n: number) => string; onBet: (id: string) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      const pick = options[Number(e.key) - 1];
      if (!pick) return;
      e.preventDefault();
      onBet(pick.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div className="ballpark-grid" role="group" aria-label="Bet on a guess">
      {options.map((g, i) => (
        <button key={g.id} type="button" className="ballpark-pick" onClick={() => onBet(g.id)} aria-keyshortcuts={String(i + 1)}>
          <kbd className="ballpark-kbd" aria-hidden="true">
            {i + 1}
          </kbd>
          <Avatar player={info(g.id)} size={36} />
          <span className="ballpark-pick-name">{info(g.id).name}</span>
          <span className="ballpark-pick-num">{fmt(g.guess)}</span>
        </button>
      ))}
    </div>
  );
}

function Waiting({ ids, done, info, me }: { ids: string[]; done: string[]; info: (id: string) => PlayerInfo; me: string | null }) {
  return (
    <div className="ballpark-done-row">
      {ids.map((id) => (
        <span key={id} className={`ballpark-done${done.includes(id) ? " ballpark-done-on" : ""}`} title={id === me ? "You" : info(id).name}>
          <Avatar player={info(id)} size={34} />
        </span>
      ))}
    </div>
  );
}

function BallparkGame({ game, room, view, play, me, host, send }: PlayProps<BallparkView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const name = (id: string) => (id === me ? "You" : info(id).name);
  const s = play.settings;
  const q = play.question;
  const r = play.result;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const hereIds = play.players.filter((p) => !p.left).map((p) => p.id);
  const fmt = (n: number) => formatNumber(n, !!q?.year);

  // A new question starts at the top, where the pad is, even if the last reveal was scrolled down on a phone.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [q?.key]);

  const title = play.phase === "over" ? "Game over" : q ? `Question ${q.index} of ${q.total}${q.bonus ? " · Bonus" : ""}` : "Ballpark";
  const line = `${s.questions} questions · ${s.guessTime} s to guess`;

  const myRow = r?.rows.find((x) => x.id === me);
  const myBet = r?.bets.find((b) => b.by === me);
  const rows = play.players.map((p) => {
    const row = r?.rows.find((x) => x.id === p.id);
    const bet = r?.bets.find((b) => b.by === p.id);
    const gained = (row?.points ?? 0) + (bet?.points ?? 0);
    return {
      id: p.id,
      score: p.score,
      left: p.left,
      note:
        play.phase === "guess"
          ? play.done.includes(p.id)
            ? "guessed"
            : "thinking"
          : play.phase === "bet"
            ? play.done.includes(p.id)
              ? "bet placed"
              : "betting"
            : play.phase === "reveal"
              ? gained
                ? `+${gained}`
                : row
                  ? `off by ${fmt(row.off)}`
                  : "no guess"
              : `closest ${p.firsts}×`,
      hot: play.phase === "reveal" && gained > 0,
    };
  });

  const chip = (() => {
    if (play.phase !== "reveal" || !r || !seated) return null;
    if (!myRow) return { cls: "race-chip-quiet", text: "No guess" };
    const betText = myBet ? (myBet.points ? `, bet right +${myBet.points}` : ", bet missed") : "";
    if (myRow.off === 0) return { cls: "race-chip-good", text: `Spot on, +${myRow.points}${betText}` };
    if (myRow.points) return { cls: "race-chip-good", text: `${myRow.place === 1 ? "Closest" : `${place(myRow.place)} closest`}, +${myRow.points}${betText}` };
    return { cls: myBet?.points ? "race-chip-good" : "race-chip-bad", text: `Off by ${fmt(myRow.off)}${betText}` };
  })();

  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const best = (key: "firsts" | "exact" | "bets") => [...play.players].sort((a, b) => b[key] - a[key])[0];
  const nearest = best("firsts");
  const bullseye = best("exact");
  const kicker = [
    nearest?.firsts ? `Closest most often: ${name(nearest.id)}` : null,
    bullseye?.exact ? `Spot on: ${name(bullseye.id)} ${bullseye.exact}×` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const marks = (play.guesses ?? []).map((g) => ({ id: g.id, value: g.guess }));
  const betsOn = new Map<string, string[]>();
  for (const b of r?.bets ?? []) betsOn.set(b.on, [...(betsOn.get(b.on) ?? []), b.by]);

  let stage: ReactNode = null;
  if (q && play.phase === "guess") {
    stage = (
      <>
        {seated && play.myGuess === null ? (
          <Pad key={q.key} year={q.year} onGuess={(n) => send({ t: "guess", n })} />
        ) : (
          <div className="ballpark-wait">
            {seated ? (
              <span className="ballpark-wait-big">
                Locked in: <span className="ballpark-mine">{fmt(play.myGuess ?? 0)}</span>
              </span>
            ) : (
              <span className="ballpark-wait-big">Everyone is guessing</span>
            )}
            <span className="ballpark-hint">
              {play.done.length} of {hereIds.length} have guessed
            </span>
            <Waiting ids={hereIds} done={play.done} info={info} me={me} />
          </div>
        )}
        {host ? (
          <button type="button" className="btn btn-quiet btn-sm ballpark-host" onClick={() => send({ t: "next" })}>
            Stop guessing
          </button>
        ) : null}
      </>
    );
  } else if (q && play.phase === "bet") {
    const options = (play.guesses ?? []).filter((g) => g.id !== me).sort((a, b) => a.guess - b.guess);
    stage = (
      <>
        <p className="ballpark-hint ballpark-center">
          Bonus: whose guess is closest? A right bet scores {ballparkPoints.bet}.
          {play.canBet && !play.myBet ? <span className="ballpark-kbd-line"> Press 1–{Math.min(9, options.length)} to bet.</span> : null}
        </p>
        <NumberLine marks={marks} answer={null} year={q.year} info={info} me={me} />
        {play.canBet && !play.myBet ? (
          <BetPicks options={options} info={info} fmt={fmt} onBet={(on) => send({ t: "bet", on })} />
        ) : (
          <div className="ballpark-wait">
            {play.myBet ? (
              <span className="ballpark-wait-big">
                You bet on <span className="ballpark-mine">{info(play.myBet).name}</span>
              </span>
            ) : null}
            <span className="ballpark-hint">
              {play.done.length} {play.done.length === 1 ? "bet" : "bets"} in
            </span>
            <Waiting ids={hereIds} done={play.done} info={info} me={me} />
          </div>
        )}
        {host ? (
          <button type="button" className="btn btn-quiet btn-sm ballpark-host" onClick={() => send({ t: "next" })}>
            Reveal now
          </button>
        ) : null}
      </>
    );
  } else if (q && play.phase === "reveal" && r) {
    stage = (
      <>
        <p className="ballpark-answer" key={q.key}>
          {fmt(r.answer)}
        </p>
        <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
        <NumberLine marks={marks} answer={r.answer} year={q.year} info={info} me={me} />
        {r.rows.length ? (
          <ol className="ballpark-rows" aria-label="Guesses, closest first">
            {r.rows.map((row) => (
              <li key={row.id} className={`ballpark-row${row.id === me ? " ballpark-row-me" : ""}${row.place === 1 ? " ballpark-row-top" : ""}`}>
                <span className="ballpark-row-place">{place(row.place)}</span>
                <Avatar player={info(row.id)} size={30} />
                <span className="ballpark-row-name">
                  <strong>{name(row.id)}</strong>
                  {betsOn.get(row.id)?.length ? (
                    <span className="ballpark-row-bets" aria-label={`${betsOn.get(row.id)!.length} bet on this`}>
                      {betsOn.get(row.id)!.slice(0, 6).map((id) => (
                        <Avatar key={id} player={info(id)} size={18} />
                      ))}
                    </span>
                  ) : null}
                </span>
                <span className="ballpark-row-num">
                  <strong>{fmt(row.guess)}</strong>
                  <span>{row.off === 0 ? "spot on" : `off by ${fmt(row.off)}`}</span>
                </span>
                <span className="ballpark-row-points">{row.points ? `+${row.points}` : ""}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ballpark-hint ballpark-center">Nobody guessed</p>
        )}
        {host ? (
          <button type="button" className="btn btn-lime ballpark-host" onClick={() => send({ t: "next" })}>
            {q.index < q.total ? "Next question" : "See scores"}
          </button>
        ) : null}
      </>
    );
  }

  return (
    <div className="game ballpark">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage ballpark-stage" aria-label="Ballpark">
          {q && play.phase !== "over" ? (
            <div className="ballpark-top">
              <h2 className={`ballpark-q${seated ? "" : " ballpark-q-big"}`} key={q.key}>
                {q.text}
              </h2>
              {play.phase !== "reveal" ? <Timer seconds={left} size={58} /> : null}
            </div>
          ) : null}
          {stage}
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
          kicker={kicker || `${s.questions} questions`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "ballpark", settings: view.playSettings.ballpark ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: BallparkSetup, Play: BallparkGame };
