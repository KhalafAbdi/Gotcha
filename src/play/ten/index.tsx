import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { defaultTenSettings, realMs, tenChoices, tenOverMs, tenPoints, tenRules, tenSpotOnBonus, type TenKind, type TenResult, type TenSettings, type TenTwist, type TenView } from "../../../shared/play/ten.ts";
import { Avatar } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./ten.css";

const icons = {
  rounds: "M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0zM12 8v4l3 2",
  hide: "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6",
};

function TenSetup({ game, initial, players, onClose, onStart }: SetupProps<TenSettings>) {
  const [s, setS] = useState<TenSettings>(() => tenRules.cleanSettings(initial ?? defaultTenSettings));
  return (
    <SetupSheet
      game={game}
      blurb="A clock starts on every screen, then goes dark. Stop it as close to the target as you can."
      players={players}
      minPlayers={tenRules.minPlayers}
      maxPlayers={tenRules.maxPlayers}
      problem={null}
      onReset={() => setS(defaultTenSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="ten-rounds" icon={icons.rounds} label="Rounds" hint={`${tenPoints.slice(0, -1).join(", ")} and ${tenPoints[tenPoints.length - 1]} points by place, +${tenSpotOnBonus} for spot on`}>
        <NumberSelect id="ten-rounds" value={s.rounds} options={tenChoices.rounds} format={(n) => `${n} rounds`} onChange={(rounds) => setS({ ...s, rounds })} />
      </SettingRow>
      <SettingRow id="ten-hide" icon={icons.hide} label="Clock goes dark" hint="How long you see it run">
        <NumberSelect id="ten-hide" value={s.hideMs} options={tenChoices.hideMs} format={(n) => `After ${n / 1000} s`} onChange={(hideMs) => setS({ ...s, hideMs })} />
      </SettingRow>
    </SetupSheet>
  );
}

const twistText: Record<TenKind, { name: string; hint: string }> = {
  ten: { name: "Ten", hint: "Count in your head" },
  seven: { name: "Seven", hint: "A shorter one" },
  fifteen: { name: "Fifteen", hint: "A longer one" },
  short: { name: "Five", hint: "A quick one" },
  long: { name: "Twenty", hint: "The long one. Stay with it." },
  fast: { name: "Fast clock", hint: "The clock runs 1.5× fast" },
  double: { name: "Double speed", hint: "The clock runs 2× fast" },
  slow: { name: "Slow clock", hint: "The clock runs at half speed" },
  down: { name: "Countdown", hint: "The clock counts down" },
};

/** Two decimals, with a real minus. */
const fmt = (ms: number) => `${ms < 0 ? "−" : ""}${(Math.abs(ms) / 1000).toFixed(2)}`;
/** What the clock showed: counting down rounds show the time left. */
const shown = (t: TenTwist, clock: number) => (t.down ? t.target - clock : clock);
const goal = (t: TenTwist) => (t.down ? 0 : t.target);
const offText = (off: number) => (off === 0 ? "spot on" : `${fmt(Math.abs(off))} s ${off < 0 ? "early" : "late"}`);

/**
 * When this device started the clock, by performance.now(). A phone that opens mid-round (a reload) starts from the
 * server’s start instead.
 */
function useClockStart(key: string | null, startedAt: number, serverNow: () => number) {
  const start = useRef<{ key: string; at: number } | null>(null);
  useLayoutEffect(() => {
    if (key === null || start.current?.key === key) return;
    const late = serverNow() - startedAt;
    start.current = { key, at: performance.now() - (late > 600 ? late : 0) };
  }, [key, startedAt, serverNow]);
  return start;
}

const away = { name: "?", color: "#6f6a82" };

function TenGame({ game, room, view, play, me, host }: PlayProps<TenView>) {
  const left = useSecondsLeft(play.phaseEndsAt, room.serverNow);
  const running = play.phase === "run" ? play.roundKey : null;
  const start = useClockStart(running, play.startedAt, room.serverNow);
  const [mine, setMine] = useState<{ key: string; ms: number } | null>(null);
  const [late, setLate] = useState<string | null>(null);
  const clockEl = useRef<HTMLSpanElement>(null);

  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string) => byId.get(id) ?? { id, connected: false, ...away };
  const nameOf = (id: string) => (id === me ? "You" : info(id).name);
  const s = play.settings;
  const t = play.twist;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const stopped = play.stopped || mine?.key === play.roundKey;
  const tooLate = late === play.roundKey;
  const last = play.round === s.rounds && s.rounds > 1;
  const name = last && t.kind === "ten" ? "Back to ten" : twistText[t.kind].name;
  const hint = t.down ? `${twistText.down.hint} from ${fmt(t.target)}` : twistText[t.kind].hint;

  // The clock: drawn straight into the element every frame, dark after the hide time.
  useEffect(() => {
    if (running === null) return;
    let frame = 0;
    const draw = () => {
      const el = clockEl.current;
      const at = start.current?.key === running ? start.current.at : null;
      if (el && at !== null) {
        const ms = performance.now() - at;
        const dark = ms >= s.hideMs;
        el.textContent = dark ? "?.??" : fmt(Math.max(0, shown(t, Math.round(ms * t.speed))));
        el.dataset.dark = dark ? "1" : "";
        if (ms > realMs(t) + tenOverMs) setLate(running);
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [running, s.hideMs, t, start]);

  function stop() {
    if (!seated || stopped || tooLate || running === null) return;
    const at = start.current?.key === running ? start.current.at : null;
    if (at === null) return;
    const ms = Math.round(performance.now() - at);
    room.send({ t: "move", move: { t: "stop", round: running, ms } });
    setMine({ key: running, ms });
    navigator.vibrate?.(30);
  }

  // Space or Enter stops too, for anyone playing on a laptop.
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      const other = t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLButtonElement && !t.classList.contains("ten-stop"));
      if ((e.key === " " || e.key === "Enter") && !e.repeat && !other) {
        e.preventDefault();
        stopRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = play.results;
  const best = results.find((r) => r.place === 1);
  const myResult = results.find((r) => r.id === me);
  const title =
    play.phase === "over"
      ? "Game over"
      : play.phase === "result"
        ? best
          ? `${nameOf(best.id)} ${best.id === me ? "were" : "was"} closest`
          : "Nobody stopped the clock"
        : `Round ${play.round} of ${s.rounds}`;
  const line = `${s.rounds} rounds · dark after ${s.hideMs / 1000} s`;
  const rows = play.players.map((p) => ({
    id: p.id,
    score: p.score,
    left: p.left,
    note: p.best ? `best ${fmt(Math.abs(p.best.off))} off` : undefined,
    hot: play.phase === "result" && results.some((r) => r.id === p.id && r.points > 0),
  }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const closest = play.players.filter((p) => p.best).sort((a, b) => Math.abs(a.best?.off ?? 0) - Math.abs(b.best?.off ?? 0))[0];
  const kicker = closest?.best ? `Closest ever: ${closest.id === me ? "you" : info(closest.id).name}, ${offText(closest.best.off)} in round ${closest.best.round}` : `${s.rounds} rounds`;

  let stage;
  if (play.phase === "ready") {
    stage = (
      <div className="ten-card ten-ready" key={`ready${play.roundKey}`}>
        <span className="ten-twist">{name}</span>
        <span className="ten-label">Stop at</span>
        <span className="ten-big">{fmt(goal(t))}</span>
        <span className="ten-hint">{hint}</span>
        <span className="ten-count">Starts in {Math.max(1, left)}</span>
      </div>
    );
  } else if (play.phase === "run") {
    stage = (
      <div className={`ten-run${seated ? "" : " ten-run-screen"}`}>
        <div className="ten-card ten-clock-card">
          <span className="ten-label">
            {name} · stop at {fmt(goal(t))}
          </span>
          {/* Filled in by the frame loop, not by React. */}
          <span className="ten-big ten-clock" ref={clockEl} />

        </div>
        {seated ? (
          <button
            type="button"
            className={`ten-stop${stopped ? " ten-stop-done" : tooLate ? " ten-stop-late" : ""}`}
            onPointerDown={(e) => {
              e.preventDefault();
              stop();
            }}
            disabled={stopped || tooLate}
          >
            <span className="ten-stop-word">{stopped ? "Stopped" : tooLate ? "Time’s up" : "Stop"}</span>
            <span className="ten-stop-hint">{stopped ? "Waiting for the rest" : tooLate ? "You didn’t stop in time" : "Tap when you think it’s there"}</span>
            {!stopped && !tooLate ? <span className="ten-key">or press Space</span> : null}
          </button>
        ) : (
          <p className="ten-watch">Everyone’s counting</p>
        )}
      </div>
    );
  } else {
    stage = <Results results={results} twist={t} me={me} mine={myResult} info={info} nameOf={nameOf} />;
  }

  return (
    <div className="game ten">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage" aria-label="Ten">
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
          kicker={kicker}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "ten", settings: view.playSettings.ten ?? s })}
        />
      ) : null}
    </div>
  );
}

/** The round’s stops, closest first: a bar out from the target, left for early and right for late. */
function Results({ results, twist, me, mine, info, nameOf }: { results: TenResult[]; twist: TenTwist; me: string | null; mine: TenResult | undefined; info: (id: string) => PlayerInfo; nameOf: (id: string) => string }) {
  const max = Math.min(tenOverMs, Math.max(500, ...results.map((r) => Math.abs(r.off ?? 0))));
  return (
    <div className="ten-result">
      {mine ? (
        <p className="ten-you">
          {mine.clock !== null ? fmt(shown(twist, mine.clock)) : "No stop"}
          <span className="ten-you-off">{mine.off !== null ? offText(mine.off) : "too late"}</span>
          <span className="ten-you-pts">+{mine.points}</span>
        </p>
      ) : (
        <p className="ten-you">
          {fmt(goal(twist))}
          <span className="ten-you-off">the target</span>
        </p>
      )}
      <div className="ten-axis" aria-hidden="true">
        <span>Early</span>
        <span>{fmt(goal(twist))}</span>
        <span>Late</span>
      </div>
      <ol className="ten-bars" aria-label="This round">
        {results.map((r, i) => {
          const w = r.off !== null ? Math.max(1.5, (Math.min(Math.abs(r.off), max) / max) * 50) : 0;
          return (
            <li key={r.id} className={`ten-bar${r.id === me ? " ten-bar-you" : ""}${r.place === 1 ? " ten-bar-first" : ""}`} style={{ animationDelay: `${i * 0.05}s` }}>
              <Avatar player={info(r.id)} size={28} />
              <span className="ten-bar-name">{nameOf(r.id)}</span>
              <span className="ten-bar-track">
                {r.off !== null ? <span className={`ten-bar-fill ${r.off < 0 ? "ten-early" : "ten-late"}`} style={{ width: `${w}%`, [r.off < 0 ? "right" : "left"]: "50%" }} /> : null}
              </span>
              <span className="ten-bar-time">{r.clock !== null ? fmt(shown(twist, r.clock)) : "–"}</span>
              <span className="ten-bar-off">{r.off !== null ? `${r.off < 0 ? "−" : "+"}${fmt(Math.abs(r.off))}` : "no stop"}</span>
              <span className="ten-bar-pts">{r.points ? `+${r.points}` : ""}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export const screens: PlayScreens = { Setup: TenSetup, Play: TenGame };
