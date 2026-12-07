import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import type { OddView } from "../../../shared/play/odd.ts";
import { cleanOddSettings, defaultOddSettings, oddChoices, oddMaxAnswer, oddPoints, type OddSettings } from "../../../shared/play/odd-settings.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./odd.css";

const icons = {
  rounds: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4",
  answer: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  talk: "M4 5h16v11H9l-5 4V5z",
  pack: "M4 7h16v13H4zM8 7V4h8v3",
};

function OddSetup({ game, initial, players, onClose, onStart }: SetupProps<OddSettings>) {
  const [s, setS] = useState<OddSettings>(() => cleanOddSettings(initial ?? defaultOddSettings));
  return (
    <SetupSheet
      game={game}
      blurb="Everyone answers the same question, except one player who got a different one. Find them."
      players={players}
      minPlayers={4}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultOddSettings)}
      onStart={() => onStart(cleanOddSettings(s))}
      onClose={onClose}
    >
      <SettingRow id="odd-rounds" icon={icons.rounds} label="Rounds" hint="A new question and odd one each">
        <NumberSelect id="odd-rounds" value={s.rounds} options={oddChoices.rounds} onChange={(rounds) => setS({ ...s, rounds })} />
      </SettingRow>
      <SettingRow id="odd-answer" icon={icons.answer} label="Time to answer">
        <NumberSelect id="odd-answer" value={s.answerTime} options={oddChoices.answerTime} format={(n) => `${n} s`} onChange={(answerTime) => setS({ ...s, answerTime })} />
      </SettingRow>
      <SettingRow id="odd-talk" icon={icons.talk} label="Time to talk" hint="Before the vote">
        <NumberSelect id="odd-talk" value={s.discussTime} options={oddChoices.discussTime} format={(n) => `${n} s`} onChange={(discussTime) => setS({ ...s, discussTime })} />
      </SettingRow>
      <SettingRow id="odd-pack" icon={icons.pack} label="Questions to ask" hint="Work leaves out age, family and home">
        <select id="odd-pack" className="select" value={s.pack} onChange={(e) => setS({ ...s, pack: e.target.value === "work" ? "work" : "everyday" })}>
          <option value="everyday">Everyday</option>
          <option value="work">Work</option>
        </select>
      </SettingRow>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Your question and a field, then a wait for the others. */
function Answering({ play, send, notice }: { play: OddView; send: (m: unknown) => void; notice: { message: string; at: number } | null }) {
  const mine = play.mine!;
  const [text, setText] = useState(mine.answer ?? "");
  const [editing, setEditing] = useState(mine.answer === null);
  const [sentAt, setSentAt] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const error = notice && sentAt > 0 && notice.at >= sentAt ? notice.message : null;

  useEffect(() => {
    if (error) setEditing(true);
  }, [error]);
  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    setSentAt(Date.now());
    send({ t: "answer", text: clean });
    setEditing(false);
    field.current?.blur();
  }

  if (!editing) {
    const waiting = play.players.filter((p) => !p.answered && !p.left).length;
    return (
      <div className="odd-card">
        <span className="odd-q">{mine.text}</span>
        <div className="odd-sent">
          <span className="odd-hint">Your answer</span>
          <strong className="odd-sent-answer">{cap(mine.answer ?? text.trim())}</strong>
        </div>
        <div className="odd-card-foot">
          <span className="odd-hint">{waiting ? `Waiting for ${waiting} more` : "Showing answers"}</span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditing(true)}>
            Change
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="odd-card" onSubmit={submit}>
      <label htmlFor="odd-answer" className="odd-q">
        {mine.text}
      </label>
      <input
        id="odd-answer"
        ref={field}
        className="odd-field"
        value={text}
        maxLength={mine.number ? 7 : oddMaxAnswer}
        inputMode={mine.number ? "numeric" : "text"}
        pattern={mine.number ? "[0-9]*" : undefined}
        autoComplete="off"
        placeholder={mine.number ? "A number" : "A few words"}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setText(mine.number ? e.target.value.replace(/\D/g, "") : e.target.value)}
      />
      <div className="odd-card-foot">
        <span className={error ? "odd-error" : "odd-hint"} role={error ? "alert" : undefined}>
          {error ?? "Keep it short. One of you has a different question."}
        </span>
        <button type="submit" className="btn btn-lime" disabled={!text.trim()}>
          Send
        </button>
      </div>
    </form>
  );
}

function DoneRow({ play, info }: { play: OddView; info: (id: string) => PlayerInfo }) {
  return (
    <div className="odd-done-row">
      {play.players
        .filter((p) => !p.left)
        .map((p) => (
          <span key={p.id} className={`odd-done${p.answered ? " odd-done-on" : ""}`} title={info(p.id).name}>
            <Avatar player={info(p.id)} size={34} />
          </span>
        ))}
    </div>
  );
}

function OddGame({ game, room, view, play, me, host, send }: PlayProps<OddView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const name = (id: string) => (id === me ? "You" : info(id).name);
  const s = play.settings;
  const r = play.result;
  const seated = me !== null && !!play.answers?.some((a) => a.id === me);
  const status = new Map(play.players.map((p) => [p.id, p]));

  const title =
    play.phase === "over"
      ? "Game over"
      : play.phase === "answer"
        ? "Answer the question"
        : play.phase === "discuss"
          ? "Whose answer doesn’t fit?"
          : play.phase === "vote"
            ? "Vote for the odd one"
            : r?.caught
              ? "Caught"
              : "Got away";
  const line = play.phase === "over" ? `${play.rounds} rounds` : `Round ${play.round} of ${play.rounds}`;

  const rows = play.players.map((p) => ({
    id: p.id,
    score: p.score,
    left: p.left,
    note: p.left
      ? "away"
      : play.phase === "answer"
        ? p.answered
          ? "answered"
          : "answering"
        : play.phase === "vote"
          ? p.voted
            ? "voted"
            : "voting"
          : `spotted ${p.spotted}`,
    hot: play.phase === "reveal" && !!r && (r.points[p.id] ?? 0) > 0,
  }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const sharp = [...play.players].sort((a, b) => b.spotted - a.spotted)[0];
  const sly = [...play.players].sort((a, b) => b.escaped - a.escaped)[0];
  const lower = (id: string) => (id === me ? "you" : info(id).name);
  const kicker = [sharp && sharp.spotted ? `Sharpest eye: ${lower(sharp.id)}` : null, sly && sly.escaped ? `Best at blending in: ${lower(sly.id)}` : null]
    .filter(Boolean)
    .join(" · ");

  const picks = new Map<string, string[]>();
  for (const v of r?.votes ?? []) picks.set(v.pick, [...(picks.get(v.pick) ?? []), v.by]);
  const myPoints = r && me ? (r.points[me] ?? 0) : 0;

  const chip =
    play.phase === "reveal" && r
      ? r.odd === me
        ? r.caught
          ? { cls: "race-chip-bad", text: "You were the odd one, caught" }
          : { cls: "race-chip-good", text: `You got away, +${myPoints}` }
        : r.caught
          ? myPoints
            ? { cls: "race-chip-good", text: `You spotted ${info(r.odd).name}, +${myPoints}` }
            : seated
              ? { cls: "race-chip-quiet", text: `${info(r.odd).name} was caught` }
              : { cls: "race-chip-good", text: `${info(r.odd).name} was caught` }
          : { cls: seated ? "race-chip-bad" : "race-chip-plain", text: `${info(r.odd).name} got away, +${oddPoints.escape}` }
      : null;

  const toVote = play.phase === "vote" && seated;
  const waitingVotes = play.voters - play.voted;
  // Keys 1–9 and 0 vote for the answers you can pick, in the order they show.
  const pickable = toVote && !play.myVote ? (play.answers ?? []).filter((a) => a.id !== me && !status.get(a.id)?.left).map((a) => a.id) : [];
  const pickKey = pickable.join();
  useEffect(() => {
    if (!pickKey) return;
    const ids = pickKey.split(",");
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      const i = e.key === "0" ? 9 : "123456789".indexOf(e.key);
      if (i >= 0 && ids[i]) send({ t: "vote", pick: ids[i] });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickKey, send]);

  return (
    <div className="game odd">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage odd-stage" aria-label="Odd one">
          {play.phase === "answer" ? (
            <>
              <div className="odd-top">
                <span className="odd-hint">Nobody knows who has the other question. Not even them.</span>
                <Timer seconds={left} size={58} />
              </div>
              {play.mine ? (
                <Answering key={`${play.round}`} play={play} send={send} notice={room.notice} />
              ) : (
                <div className="odd-wait">
                  <span className="odd-wait-big">Everyone is answering on their own device</span>
                  <span className="odd-hint">
                    {play.players.filter((p) => p.answered && !p.left).length} of {play.voters} done
                  </span>
                  <DoneRow play={play} info={info} />
                </div>
              )}
              {host ? (
                <button type="button" className="btn btn-quiet btn-sm odd-host" onClick={() => send({ t: "next" })}>
                  Show answers now
                </button>
              ) : null}
            </>
          ) : play.question && play.answers ? (
            <>
              <div className="odd-top">
                <div className="odd-question">
                  <span className="odd-hint">{play.phase === "reveal" ? "Everyone’s question" : "The question was"}</span>
                  <strong>{play.question.text}</strong>
                  {play.phase === "reveal" && r ? (
                    <span className="odd-cousin">
                      {r.odd === me ? "You had" : `${info(r.odd).name} had`} <em>“{r.cousin}”</em>
                    </span>
                  ) : null}
                </div>
                {play.phase === "discuss" || play.phase === "vote" ? <Timer seconds={left} size={58} /> : null}
              </div>
              {play.phase === "reveal" ? (
                <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
              ) : (
                <p className="odd-hint odd-center">
                  {play.phase === "discuss"
                    ? "Talk it over. Ask people about their answers."
                    : toVote
                      ? play.myVote
                        ? `Locked in. ${waitingVotes ? `Waiting for ${waitingVotes} more` : "Revealing"}`
                        : "Who had a different question? Not you, surely."
                      : `${play.voted} of ${play.voters} have voted`}
                </p>
              )}
              <div className="odd-grid" role="group" aria-label="Answers">
                {play.answers.map((a) => {
                  const p = status.get(a.id);
                  const odd = r?.odd === a.id;
                  const mine = play.myVote === a.id;
                  const by = picks.get(a.id) ?? [];
                  const canPick = toVote && !play.myVote && a.id !== me && !p?.left;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={`odd-answer${mine ? " odd-answer-mine" : ""}${odd ? " odd-answer-odd" : ""}${play.phase === "reveal" && !odd ? " odd-answer-dim" : ""}${canPick ? " odd-answer-pick" : ""}${play.phase === "vote" && a.id === me ? " odd-answer-self" : ""}${p?.left ? " player-away" : ""}`}
                      disabled={!canPick}
                      onClick={() => send({ t: "vote", pick: a.id })}
                    >
                      {canPick && pickable.indexOf(a.id) < 10 ? <kbd className="odd-key">{(pickable.indexOf(a.id) + 1) % 10}</kbd> : null}
                      <Avatar player={info(a.id)} size={40} />
                      <span className="odd-answer-text">
                        <span className="odd-answer-name">{name(a.id)}</span>
                        <strong className={a.answer === null ? "odd-none" : undefined}>{a.answer === null ? "No answer" : cap(a.answer)}</strong>
                      </span>
                      {play.phase === "reveal" && by.length ? (
                        <span className="odd-pickers" aria-label={`${by.length} voted`}>
                          {by.slice(0, 5).map((id) => (
                            <Avatar key={id} player={info(id)} size={20} />
                          ))}
                          {by.length > 5 ? <span className="odd-more">+{by.length - 5}</span> : null}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {host ? (
                <button
                  key={`${play.round}-${play.phase}`}
                  type="button"
                  // On the reveal, Enter moves on.
                  autoFocus={play.phase === "reveal"}
                  className={`btn ${play.phase === "reveal" ? "btn-lime" : "btn-quiet btn-sm"} odd-host`}
                  onClick={() => send({ t: "next" })}>
                  {play.phase === "discuss" ? "Vote now" : play.phase === "vote" ? "Reveal now" : play.round < play.rounds ? "Next round" : "See scores"}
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
          kicker={kicker || `${play.rounds} rounds`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "odd", settings: view.playSettings.odd ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: OddSetup, Play: OddGame };
