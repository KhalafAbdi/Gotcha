import { useEffect, useState } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { splitPoints, type SplitView } from "../../../shared/play/split.ts";
import { cleanSplitSettings, defaultSplitSettings, splitChoices, type SplitSettings } from "../../../shared/play/split-settings.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./split.css";

const icons = {
  rounds: "M4 6h16M4 12h16M4 18h10",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  pack: "M4 7h16v13H4zM8 7V4h8v3",
  show: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
};

function SplitSetup({ game, initial, players, onClose, onStart }: SetupProps<SplitSettings>) {
  const [s, setS] = useState<SplitSettings>(() => cleanSplitSettings(initial ?? defaultSplitSettings));
  return (
    <SetupSheet
      game={game}
      blurb="Agree or disagree in secret, then guess how many of you agree. Spot on scores 3, one off scores 1."
      players={players}
      minPlayers={4}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultSplitSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="split-rounds" icon={icons.rounds} label="Statements" hint="How many in a game">
        <NumberSelect id="split-rounds" value={s.rounds} options={splitChoices.rounds} onChange={(rounds) => setS({ ...s, rounds })} />
      </SettingRow>
      <SettingRow id="split-time" icon={icons.time} label="Time to vote" hint="For each statement">
        <NumberSelect id="split-time" value={s.time} options={splitChoices.time} format={(n) => `${n} s`} onChange={(time) => setS({ ...s, time })} />
      </SettingRow>
      <SettingRow id="split-pack" icon={icons.pack} label="Statements about" hint="Food, habits and taste, or office life">
        <select id="split-pack" className="select" value={s.pack} onChange={(e) => setS({ ...s, pack: e.target.value === "work" ? "work" : "everyday" })}>
          <option value="everyday">Everyday</option>
          <option value="work">Work</option>
        </select>
      </SettingRow>
      <SettingRow id="split-show" icon={icons.show} label="Who voted what" hint="Hidden shows only the split">
        <select id="split-show" className="select" value={s.showVotes ? "on" : "off"} onChange={(e) => setS({ ...s, showVotes: e.target.value === "on" })}>
          <option value="on">Shown</option>
          <option value="off">Hidden</option>
        </select>
      </SettingRow>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };

/** Agree or disagree, and a guess, then one Lock in. */
function Voting({ play, send }: { play: SplitView; send: (m: unknown) => void }) {
  const [agree, setAgree] = useState<boolean | null>(null);
  const [guess, setGuess] = useState(() => Math.round(play.size / 2));
  const max = play.size;
  const set = (n: number) => setGuess(Math.min(max, Math.max(0, n)));
  const lock = () => agree !== null && send({ t: "lock", agree, guess });

  // Keys for laptops: A / D or ← / → to pick a side, + / − or ↑ / ↓ for the count, Enter to lock in.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.repeat && e.key === "Enter")) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select") && !target.classList.contains("split-range")) return;
      const k = e.key.toLowerCase();
      const onRange = target?.classList.contains("split-range");
      let done = true;
      if (k === "a" || (k === "arrowleft" && !onRange)) setAgree(true);
      else if (k === "d" || (k === "arrowright" && !onRange)) setAgree(false);
      else if (k === "+" || k === "=" || (k === "arrowup" && !onRange)) setGuess((g) => Math.min(max, g + 1));
      else if (k === "-" || k === "−" || (k === "arrowdown" && !onRange)) setGuess((g) => Math.max(0, g - 1));
      else if (k === "enter" && !target?.classList.contains("split-step")) {
        if (agree !== null) send({ t: "lock", agree, guess });
      } else done = false;
      if (done) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [agree, guess, max, send]);

  return (
    <div className="split-vote">
      <div className="split-sides" role="group" aria-label="Your vote">
        <button type="button" className={`split-side split-side-agree${agree === true ? " split-side-on" : ""}`} aria-pressed={agree === true} onClick={() => setAgree(true)}>
          Agree
        </button>
        <button type="button" className={`split-side split-side-disagree${agree === false ? " split-side-on" : ""}`} aria-pressed={agree === false} onClick={() => setAgree(false)}>
          Disagree
        </button>
      </div>
      <div className="split-guess">
        <span className="split-guess-label" id="split-guess-label">
          How many agree, you included?
        </span>
        <div className="split-stepper">
          <button type="button" className="split-step" aria-label="One fewer" disabled={guess <= 0} onClick={() => set(guess - 1)}>
            −
          </button>
          <output className="split-count" aria-labelledby="split-guess-label" aria-live="polite">
            {guess}
            <span className="split-of">of {max}</span>
          </output>
          <button type="button" className="split-step" aria-label="One more" disabled={guess >= max} onClick={() => set(guess + 1)}>
            +
          </button>
        </div>
        <input
          type="range"
          className="split-range"
          min={0}
          max={max}
          step={1}
          value={guess}
          aria-labelledby="split-guess-label"
          onChange={(e) => set(Number(e.target.value))}
        />
      </div>
      <button type="button" className="btn btn-lime split-lock" disabled={agree === null} onClick={lock}>
        {agree === null ? "Agree or disagree first" : "Lock in"}
      </button>
      <p className="split-keys" aria-hidden="true">
        <kbd>A</kbd> agree · <kbd>D</kbd> disagree · <kbd>+</kbd> <kbd>−</kbd> count · <kbd>Enter</kbd> lock in
      </p>
    </div>
  );
}

function Locked({ play, info }: { play: SplitView; info: (id: string) => PlayerInfo }) {
  return (
    <div className="split-locked-row" aria-label={`${play.locked} of ${play.voters} locked in`}>
      {play.players
        .filter((p) => !p.left)
        .map((p) => (
          <span key={p.id} className={`split-locked${p.locked ? " split-locked-on" : ""}`} title={info(p.id).name}>
            <Avatar player={info(p.id)} size={34} />
          </span>
        ))}
    </div>
  );
}

/** The split as one bar, and who stood on each side when that’s shown. */
function Bar({ play, info, me }: { play: SplitView; info: (id: string) => PlayerInfo; me: string | null }) {
  const r = play.result!;
  const total = r.agree + r.disagree;
  const pct = total ? (r.agree / total) * 100 : 50;
  const side = (agree: boolean) => r.votes.filter((v) => v.agree === agree);
  const named = play.settings.showVotes;
  return (
    <div className="split-result">
      <div className="split-bar-labels">
        <span className="split-bar-agree">Agree {r.agree}</span>
        <span className="split-bar-disagree">{r.disagree} Disagree</span>
      </div>
      <div className="split-bar" role="img" aria-label={total ? `${r.agree} agree, ${r.disagree} disagree` : "Nobody voted"}>
        {total ? (
          <>
            <span className="split-bar-fill split-bar-fill-agree" style={{ width: `${pct}%` }} />
            <span className="split-bar-fill split-bar-fill-disagree" style={{ width: `${100 - pct}%` }} />
          </>
        ) : null}
      </div>
      {named ? (
        <div className="split-who">
          {[true, false].map((agree) => (
            <div key={String(agree)} className={`split-who-side${agree ? "" : " split-who-right"}`} aria-label={agree ? "Agreed" : "Disagreed"}>
              {side(agree).map((v) => (
                <span key={v.id} className={`split-who-one${v.id === me ? " split-who-me" : ""}`} title={v.id === me ? "You" : info(v.id).name}>
                  <Avatar player={info(v.id)} size={38} />
                  <span className="split-who-name">{v.id === me ? "You" : info(v.id).name}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <p className="split-hint split-center">Votes are hidden this game</p>
      )}
    </div>
  );
}

/** Everyone’s guess on a line from 0 to the number of players, the real count lit. */
function Guesses({ play, info, me }: { play: SplitView; info: (id: string) => PlayerInfo; me: string | null }) {
  const r = play.result!;
  const cells = Array.from({ length: play.size + 1 }, (_, n) => n);
  return (
    <div className="split-line-wrap">
      <span className="split-hint">Guesses</span>
      <div className="split-line" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((n) => {
          const off = Math.abs(n - r.agree);
          const here = r.votes.filter((v) => v.guess === n);
          return (
            <div key={n} className={`split-cell${off === 0 ? " split-cell-exact" : off === 1 ? " split-cell-close" : ""}`}>
              <div className="split-cell-stack">
                {here.map((v) => (
                  <span key={v.id} className={v.id === me ? "split-cell-me" : undefined} title={v.id === me ? "You" : info(v.id).name}>
                    <Avatar player={info(v.id)} size={26} />
                  </span>
                ))}
              </div>
              <span className="split-cell-n">{n}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SplitGame({ game, room, view, play, me, host, send }: PlayProps<SplitView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const s = play.settings;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const r = play.result;
  const mineResult = r?.votes.find((v) => v.id === me);

  const title = play.phase === "over" ? "Game over" : `Statement ${play.number} of ${play.total}`;
  const line = `${s.rounds} statements · ${s.time} s each`;

  const rows = play.players.map((p) => {
    const v = r?.votes.find((x) => x.id === p.id);
    return {
      id: p.id,
      score: p.score,
      left: p.left,
      note: play.phase === "vote" ? (p.locked ? "locked in" : "thinking") : play.phase === "reveal" ? (v ? `guessed ${v.guess}${v.points ? `, +${v.points}` : ""}` : "no vote") : `${p.exact} spot on`,
      hot: !!v && v.points > 0,
    };
  });
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const name = (id: string) => (id === me ? "you" : info(id).name);
  const sharp = [...play.players].sort((a, b) => b.exact - a.exact)[0];
  const lone = [...play.players].sort((a, b) => b.alone - a.alone)[0];
  const kicker = [sharp && sharp.exact ? `Reads the room: ${name(sharp.id)}` : null, s.showVotes && lone && lone.alone ? `Most often outvoted: ${name(lone.id)}` : null]
    .filter(Boolean)
    .join(" · ");

  const chip =
    play.phase === "reveal" && r
      ? mineResult
        ? mineResult.points === splitPoints.exact
          ? { cls: "race-chip-good", text: `Spot on, +${mineResult.points}` }
          : mineResult.points
            ? { cls: "race-chip-good", text: `One off, +${mineResult.points}` }
            : { cls: "race-chip-bad", text: `You said ${mineResult.guess}, it was ${r.agree}` }
        : seated
          ? { cls: "race-chip-quiet", text: "No vote" }
          : null
      : null;

  return (
    <div className="game split">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage split-stage" aria-label="Split">
          {play.phase !== "over" ? (
            <div className="split-top">
              <p className={`split-text${play.phase === "reveal" ? " split-text-small" : seated ? "" : " split-text-big"}`} key={play.number}>
                {play.text}
              </p>
              {play.phase === "vote" ? <Timer seconds={left} size={58} /> : null}
            </div>
          ) : null}

          {play.phase === "vote" ? (
            seated && !play.mine ? (
              <Voting key={play.number} play={play} send={send} />
            ) : (
              <div className="split-wait">
                {play.mine ? (
                  <span className="split-wait-big">
                    You {play.mine.agree ? "agree" : "disagree"} and guessed {play.mine.guess}
                  </span>
                ) : (
                  <span className="split-wait-big split-wait-screen">Agree or disagree? Everyone votes on their own device</span>
                )}
                <span className="split-hint">
                  {play.locked} of {play.voters} locked in
                </span>
                <Locked play={play} info={info} />
                {seated ? null : (
                  <span className="split-hint">
                    Spot on scores {splitPoints.exact}, one off scores {splitPoints.close}
                  </span>
                )}
              </div>
            )
          ) : null}

          {play.phase === "reveal" && r ? (
            <>
              <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
              <Bar play={play} info={info} me={me} />
              <Guesses play={play} info={info} me={me} />
            </>
          ) : null}

          {host && play.phase === "vote" ? (
            <button type="button" className="btn btn-quiet btn-sm split-host" onClick={() => send({ t: "next" })}>
              Reveal now
            </button>
          ) : null}
          {host && play.phase === "reveal" ? (
            <button type="button" className="btn btn-lime split-host" onClick={() => send({ t: "next" })}>
              {play.number < play.total ? "Next statement" : "See scores"}
            </button>
          ) : null}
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
          kicker={kicker || `${s.rounds} statements`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "split", settings: view.playSettings.split ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: SplitSetup, Play: SplitGame };
