import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { whoPoints, whoQuickMs, type WhoView } from "../../../shared/play/who.ts";
import { cleanWhoSettings, defaultWhoSettings, whoChoices, whoMaxAnswer, whoMaxCustom, type WhoSettings } from "../../../shared/play/who-settings.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./who.css";

const icons = {
  each: "M4 6h16M4 12h16M4 18h10",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  pack: "M4 7h16v13H4zM8 7V4h8v3",
};

function WhoSetup({ game, initial, players, onClose, onStart }: SetupProps<WhoSettings>) {
  const [s, setS] = useState<WhoSettings>(() => cleanWhoSettings(initial ?? defaultWhoSettings));
  const [custom, setCustom] = useState(() => s.custom.join("\n"));
  return (
    <SetupSheet
      game={game}
      blurb="Everyone answers a few questions about themselves. Then guess who wrote each answer."
      players={players}
      minPlayers={3}
      maxPlayers={10}
      problem={null}
      onReset={() => {
        setS(defaultWhoSettings);
        setCustom("");
      }}
      onStart={() => onStart(cleanWhoSettings({ ...s, custom }))}
      onClose={onClose}
    >
      <SettingRow id="who-each" icon={icons.each} label="Questions" hint="How many each player answers">
        <NumberSelect id="who-each" value={s.perPlayer} options={whoChoices.perPlayer} format={(n) => `${n} each`} onChange={(perPlayer) => setS({ ...s, perPlayer })} />
      </SettingRow>
      <SettingRow id="who-time" icon={icons.time} label="Time to guess" hint="For each answer">
        <NumberSelect id="who-time" value={s.guessTime} options={whoChoices.guessTime} format={(n) => `${n} s`} onChange={(guessTime) => setS({ ...s, guessTime })} />
      </SettingRow>
      <SettingRow id="who-pack" icon={icons.pack} label="Questions to ask" hint="Work leaves out family and home">
        <select id="who-pack" className="select" value={s.pack} onChange={(e) => setS({ ...s, pack: e.target.value === "work" ? "work" : "everyday" })}>
          <option value="everyday">Everyday</option>
          <option value="work">Work</option>
        </select>
      </SettingRow>
      <div className="custom">
        <label htmlFor="who-custom" className="setting-label">
          Your own questions
          <span className="setting-hint">One a line, up to {whoMaxCustom}. These go out first.</span>
        </label>
        <textarea
          id="who-custom"
          className="textarea who-custom"
          rows={3}
          value={custom}
          placeholder={"First concert you went to?\nWhat did you do before this job?"}
          onChange={(e) => setCustom(e.target.value)}
        />
      </div>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Answering: one card at a time, then a wait for the others. */
function Answering({ play, send, notice, info, me }: { play: WhoView; send: (m: unknown) => void; notice: { message: string; at: number } | null; info: (id: string) => PlayerInfo; me: string | null }) {
  const mine = play.mine ?? [];
  const firstOpen = mine.findIndex((s) => s.answer === null);
  const [at, setAt] = useState(firstOpen < 0 ? mine.length : firstOpen);
  const [text, setText] = useState("");
  const [sentAt, setSentAt] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const slot = mine[at];
  const error = notice && sentAt > 0 && notice.at >= sentAt ? notice.message : null;

  useEffect(() => {
    setText(slot?.answer ?? "");
    field.current?.focus();
    // A new card, or the same card with a swapped question.
  }, [at, slot?.text]);

  if (!play.mine) {
    const done = play.players.filter((p) => p.done && !p.left).length;
    const here = play.players.filter((p) => !p.left).length;
    return (
      <div className="who-wait">
        <span className="who-wait-big">Everyone is answering on their phones</span>
        <span className="who-hint">
          {done} of {here} done
        </span>
        <WhoDone play={play} info={info} me={me} />
      </div>
    );
  }

  if (!slot) {
    const waiting = play.players.filter((p) => !p.done && !p.left).length;
    return (
      <div className="who-wait">
        <span className="who-wait-big">All answered</span>
        <span className="who-hint">{waiting ? `Waiting for ${waiting} more` : "Starting"}</span>
        <WhoDone play={play} info={info} me={me} />
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setAt(0)}>
          Change my answers
        </button>
      </div>
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    setSentAt(Date.now());
    send({ t: "answer", slot: at, text: clean });
    setAt(at + 1 < mine.length ? at + 1 : mine.length);
  }

  return (
    <form className="who-card" onSubmit={submit}>
      <div className="who-steps" aria-label={`Question ${at + 1} of ${mine.length}`}>
        {mine.map((s, i) => (
          <button
            key={i}
            type="button"
            className={`who-step${i === at ? " who-step-on" : ""}${s.answer !== null ? " who-step-done" : ""}`}
            aria-label={`Question ${i + 1}`}
            onClick={() => setAt(i)}
          />
        ))}
      </div>
      <label htmlFor="who-answer" className="who-q">
        {slot.text}
      </label>
      <input
        id="who-answer"
        ref={field}
        className="who-field"
        value={text}
        maxLength={slot.number ? 7 : whoMaxAnswer}
        inputMode={slot.number ? "numeric" : "text"}
        pattern={slot.number ? "[0-9]*" : undefined}
        autoComplete="off"
        placeholder={slot.number ? "A number" : "Your answer"}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setText(slot.number ? e.target.value.replace(/\D/g, "") : e.target.value)}
      />
      <div className="who-card-foot">
        {play.canSwap ? (
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ t: "swap", slot: at })}>
            Swap question
          </button>
        ) : (
          <span className="who-hint">{error ?? "Keep it short. Others guess who wrote it."}</span>
        )}
        <button type="submit" className="btn btn-lime" disabled={!text.trim()}>
          {at + 1 < mine.length ? "Next" : "Done"}
        </button>
      </div>
      {play.canSwap && error ? (
        <span className="who-error" role="alert">
          {error}
        </span>
      ) : null}
    </form>
  );
}

function WhoDone({ play, info, me }: { play: WhoView; info: (id: string) => PlayerInfo; me: string | null }) {
  return (
    <div className="who-done-row">
      {play.players
        .filter((p) => !p.left)
        .map((p) => (
          <span key={p.id} className={`who-done${p.done ? " who-done-on" : ""}`} title={p.id === me ? "You" : info(p.id).name}>
            <Avatar player={info(p.id)} size={34} />
          </span>
        ))}
    </div>
  );
}

function WhoGame({ game, room, view, play, me, host, send }: PlayProps<WhoView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const s = play.settings;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const shown = play.shown;
  const r = play.result;

  const title =
    play.phase === "answer" ? "Answer about you" : play.phase === "over" ? "Game over" : shown ? `Answer ${shown.index} of ${shown.total}` : "Who’s who";
  const line = `${s.perPlayer} questions each · ${s.guessTime} s to guess`;

  const rows = play.players.map((p) => ({
    id: p.id,
    score: p.score,
    left: p.left,
    note: play.phase === "answer" ? (p.done ? "done" : "answering") : play.phase === "guess" && shown ? undefined : `fooled ${p.fooled}`,
    hot: play.phase === "reveal" && !!r && (r.author === p.id ? r.authorPoints > 0 : r.guesses.some((g) => g.by === p.id && g.points > 0)),
  }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const sly = [...play.players].sort((a, b) => b.fooled - a.fooled)[0];
  const sharp = [...play.players].sort((a, b) => b.right - a.right)[0];
  const name = (id: string) => (id === me ? "you" : info(id).name);
  const kicker = [sharp && sharp.right ? `Knows everyone: ${name(sharp.id)}` : null, sly && sly.fooled ? `Least predictable: ${name(sly.id)}` : null]
    .filter(Boolean)
    .join(" · ");

  const myGuess = r?.guesses.find((g) => g.by === me);
  const chip =
    play.phase === "reveal" && r
      ? r.author === me
        ? r.authorPoints
          ? { cls: "race-chip-good", text: `You fooled ${r.authorPoints}, +${r.authorPoints}` }
          : { cls: "race-chip-quiet", text: "Nobody was fooled" }
        : myGuess
          ? myGuess.points
            ? { cls: "race-chip-good", text: `Right, +${myGuess.points}` }
            : { cls: "race-chip-bad", text: `It was ${info(r.author).name}` }
          : seated
            ? { cls: "race-chip-quiet", text: "No guess" }
            : null
      : null;

  const picks = new Map<string, string[]>();
  for (const g of r?.guesses ?? []) picks.set(g.pick, [...(picks.get(g.pick) ?? []), g.by]);
  const others = play.players.filter((p) => p.id !== me);

  return (
    <div className="game who">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage who-stage" aria-label="Who’s who">
          {play.phase === "answer" ? (
            <>
              <div className="who-top">
                <Timer seconds={left} size={58} />
              </div>
              <Answering play={play} send={send} notice={room.notice} info={info} me={me} />
              {host ? (
                <button type="button" className="btn btn-quiet btn-sm who-host" onClick={() => send({ t: "next" })}>
                  Start guessing now
                </button>
              ) : null}
            </>
          ) : shown ? (
            <>
              <div className="who-top">
                <span className="who-q-small">{shown.text}</span>
                {play.phase === "guess" ? <Timer seconds={left} size={58} /> : null}
              </div>
              <p className={`who-answer${shown.number ? " who-answer-number" : ""}`} key={shown.key}>
                {cap(shown.answer)}
              </p>
              <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
              {play.phase === "guess" && play.yours ? (
                <div className="who-wait who-yours">
                  <span className="who-wait-big">This one’s yours</span>
                  <span className="who-hint">Poker face. You score for everyone you fool.</span>
                  <span className="who-hint">
                    {play.guessed} of {play.guessers} have guessed
                  </span>
                </div>
              ) : play.phase === "guess" && !seated ? (
                <p className="who-hint who-center">
                  {play.guessed} of {play.guessers} have guessed
                </p>
              ) : (
                <>
                  {play.phase === "guess" ? (
                    <p className="who-hint who-center">
                      {play.myGuess
                        ? `Locked in. ${play.guessers - play.guessed ? `Waiting for ${play.guessers - play.guessed} more` : "Revealing"}`
                        : `Who wrote it? Within ${whoQuickMs / 1000} s scores ${whoPoints.right + whoPoints.quick}`}
                    </p>
                  ) : null}
                  <div className="who-grid" role="group" aria-label="Who wrote it">
                    {(play.phase === "reveal" ? play.players : others).map((p) => {
                      const author = r?.author === p.id;
                      const chosen = play.phase === "guess" ? play.myGuess === p.id : myGuess?.pick === p.id;
                      const by = picks.get(p.id) ?? [];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`who-pick${chosen ? " who-pick-mine" : ""}${author ? " who-pick-author" : ""}${play.phase === "reveal" && !author ? " who-pick-dim" : ""}`}
                          disabled={play.phase !== "guess" || !!play.myGuess || p.left}
                          onClick={() => send({ t: "guess", pick: p.id })}
                        >
                          <Avatar player={info(p.id)} size={44} />
                          <span className="who-pick-name">{p.id === me ? "You" : info(p.id).name}</span>
                          {play.phase === "reveal" && by.length ? (
                            <span className="who-pickers" aria-label={`${by.length} picked`}>
                              {by.slice(0, 5).map((id) => (
                                <Avatar key={id} player={info(id)} size={20} />
                              ))}
                              {by.length > 5 ? <span className="who-more">+{by.length - 5}</span> : null}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              {play.phase === "reveal" && host ? (
                <button type="button" className="btn btn-lime who-host" onClick={() => send({ t: "next" })}>
                  {shown.index < shown.total ? "Next answer" : "See scores"}
                </button>
              ) : null}
            </>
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
          kicker={kicker || `${s.perPlayer} questions each`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "who", settings: view.playSettings.who ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: WhoSetup, Play: WhoGame };
