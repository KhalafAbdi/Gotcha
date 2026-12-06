import { useEffect, useRef, useState, type FormEvent } from "react";
import type { BluffView } from "../../../shared/play/bluff.ts";
import { bluffChoices, defaultBluffSettings, findPoints, foolPoints, maxFakeLength, type BluffSettings } from "../../../shared/play/bluff-settings.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, place, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./bluff.css";

const icons = {
  time: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  questions: "M9 9a3 3 0 1 1 4 2.8c-.6.3-1 1-1 1.7V15M12 18.5v.5M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z",
};

function Setup({ game, initial, players, onClose, onStart }: SetupProps<BluffSettings>) {
  const [s, setS] = useState<BluffSettings>(initial ?? defaultBluffSettings);
  const set = <K extends keyof BluffSettings>(key: K, value: BluffSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  return (
    <SetupSheet
      game={game}
      blurb="Write a fake answer that sounds real, then find the true one among everyone’s fakes."
      players={players}
      minPlayers={3}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultBluffSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="bluff-questions" icon={icons.questions} label="Questions">
        <NumberSelect id="bluff-questions" value={s.questions} options={bluffChoices.questions} onChange={(n) => set("questions", n)} />
      </SettingRow>
      <SettingRow id="bluff-time" icon={icons.time} label="Writing time" hint="To make up a fake answer">
        <NumberSelect id="bluff-time" value={s.writeTime} options={bluffChoices.writeTime} format={(n) => `${n} seconds`} onChange={(n) => set("writeTime", n)} />
      </SettingRow>
    </SetupSheet>
  );
}

// ---------------------------------------------------------------- copy

const copy = {
  meaning: "What does it mean?",
  blank: "Fill in the blank",
  of: (n: number, total: number) => `Question ${n} of ${total}`,
  writeTitle: "Write a fake answer",
  writeHint: (n: number) => `+${n} for each player it fools`,
  wordPlaceholder: "e.g. A small dog that only barks at the post",
  blankPlaceholder: "Something that sounds true",
  send: "Send",
  sent: "Your fake",
  change: "Change it",
  cancel: "Keep it",
  written: (n: number, total: number) => `${n} of ${total} written`,
  pickTitle: "Which one is real?",
  pickHint: (n: number) => `+${findPoints} if you find it, +${n} for each player your fake fools`,
  picked: (n: number) => (n === 0 ? "Everyone has picked" : `Waiting for ${n} more`),
  pickedCount: (n: number, total: number) => `${n} of ${total} picked`,
  revealing: "Who fooled whom",
  truth: "The truth",
  yours: "Yours",
  whose: (name: string) => `${name}’s`,
  yourPick: "Your pick",
  found: "Found the truth",
  missed: "Missed the truth",
  fooledNames: (list: string) => `fooled ${list}`,
  next: "Next question",
  last: "See the winner",
  nextIn: (n: number) => `Next question in ${n}`,
  lastIn: (n: number) => `The winner in ${n}`,
  written1: "Written",
  picked1: "Picked",
  writing: "Writing",
  picking: "Picking",
  away: "Away",
  you: "You",
  youIn: "you",
  and: "and",
  over: (n: number) => `Game over · ${n} questions`,
};

/** Every answer starts with a capital, so the truth’s spelling can’t stand out. */
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function names(list: string[], and: string): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} ${and} ${list[list.length - 1]}`;
}

// ---------------------------------------------------------------- parts

function Question({ play, small }: { play: BluffView; small: boolean }) {
  const { question, truth } = play;
  const cls = `bluff-question${small ? " bluff-question-small" : ""}`;
  if (question.kind === "word") {
    return (
      <div className={cls}>
        <span className="bluff-ask">{copy.meaning}</span>
        <h2 className="bluff-word">{question.text}</h2>
        {truth ? <span className="bluff-truth-line">{truth}</span> : null}
      </div>
    );
  }
  const [before, after] = question.text.split("___");
  // The blank stays on the line with the word before it.
  const lead = before.match(/^(.*?)(S*s*)$/)!;
  return (
    <div className={cls}>
      <span className="bluff-ask">{copy.blank}</span>
      <h2 className="bluff-sentence">
        {lead[1]}
        <span className="bluff-keep">
          {lead[2]}
          {truth ? <span className="bluff-filled">{truth}</span> : <span className="bluff-blank" aria-label="blank" />}
        </span>
        {after}
      </h2>
    </div>
  );
}

function WriteBox({ play, send, notice }: { play: BluffView; send: (move: unknown) => void; notice: { message: string; at: number } | null }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const writing = play.mine === null || editing;
  const error = notice && sentAt > 0 && notice.at >= sentAt ? notice.message : null;

  useEffect(() => {
    setEditing(false);
  }, [play.mine]);
  useEffect(() => {
    if (writing && window.matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, [writing]);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!text.trim()) return;
    if (text.replace(/\s+/g, " ").trim() === play.mine) return setEditing(false);
    setSentAt(Date.now());
    send({ type: "write", text });
  }

  if (!writing) {
    return (
      <div className="bluff-sent">
        <span className="bluff-label">{copy.sent}</span>
        <p className="bluff-sent-text">“{play.mine}”</p>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => {
            setText(play.mine ?? "");
            setSentAt(0);
            setEditing(true);
          }}
        >
          {copy.change}
        </button>
      </div>
    );
  }

  return (
    <form className="bluff-write" onSubmit={submit}>
      <div className="bluff-write-head">
        <label htmlFor="bluff-fake" className="bluff-write-title">
          {copy.writeTitle}
        </label>
        <span className="bluff-hint">{copy.writeHint(foolPoints)}</span>
      </div>
      <textarea
        id="bluff-fake"
        ref={field}
        className="textarea bluff-field"
        rows={2}
        maxLength={maxFakeLength}
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "bluff-error" : undefined}
        placeholder={play.question.kind === "word" ? copy.wordPlaceholder : copy.blankPlaceholder}
        onChange={(e) => {
          setText(e.target.value);
          setSentAt(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="bluff-write-foot">
        {error ? (
          <span id="bluff-error" className="bluff-error" role="alert">
            {error}
          </span>
        ) : (
          <span className="bluff-count">
            {text.length} / {maxFakeLength}
          </span>
        )}
        {editing ? (
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditing(false)}>
            {copy.cancel}
          </button>
        ) : null}
        <button type="submit" className="btn btn-lime" disabled={!text.trim()}>
          {copy.send}
        </button>
      </div>
    </form>
  );
}

function Fooled({ ids, byId }: { ids: string[]; byId: Map<string, PlayerInfo> }) {
  return (
    <span className="bluff-fooled">
      {ids.map((id) => {
        const p = byId.get(id);
        return p ? <Avatar key={id} player={p} size={26} /> : null;
      })}
    </span>
  );
}

// ---------------------------------------------------------------- the game

function Play({ game, room, view, play, me, host, send }: PlayProps<BluffView>) {
  const left = useSecondsLeft(play.endsAt ?? undefined, room.serverNow);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const seated = me !== null && play.players.includes(me);
  const nameOf = (id: string) => (id === me ? copy.youIn : (byId.get(id)?.name ?? "?"));
  const ranked = play.players
    .map((id) => byId.get(id) ?? { id, name: "?", color: "#A8A3B8", connected: false })
    .map((p) => ({ ...p, score: play.scores[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);
  const placeOf = (score: number) => ranked.findIndex((r) => r.score === score) + 1;
  const hereCount = play.players.filter((id) => byId.get(id)?.connected).length;
  const lastQuestion = play.number >= play.total;
  const small = play.phase !== "write";

  function end() {
    if (confirmEnd(game.name, play.phase === "over")) room.send({ t: "end" });
  }

  const title =
    play.phase === "write"
      ? seated && !play.mine
        ? copy.writeTitle
        : copy.written(play.done.length, play.players.length)
      : play.phase === "pick"
        ? copy.pickTitle
        : play.phase === "reveal"
          ? copy.revealing
          : play.phase === "points"
            ? copy.truth
            : "Game over";

  return (
    <div className="game bluff">
      <GameBar game={game} title={title} line={`${play.question.topic} · ${copy.of(play.number, play.total)}`} onEnd={host ? end : undefined} />

      <div className="bluff-body">
        <ol className="scoreboard bluff-scores" aria-label="Scores">
          {ranked.map((p) => {
            const done = play.done.includes(p.id);
            const note = !p.connected
              ? copy.away
              : play.phase === "write"
                ? done
                  ? copy.written1
                  : copy.writing
                : play.phase === "pick"
                  ? done
                    ? copy.picked1
                    : copy.picking
                  : p.id === me
                    ? copy.you
                    : null;
            const gain = play.results?.[p.id]?.points ?? 0;
            return (
              <li key={p.id} className={`score-row${done ? " score-row-won" : ""}${p.connected ? "" : " player-away"}${p.id === me ? " bluff-score-you" : ""}`}>
                <Avatar player={p} size={30} />
                <span className="score-place">{place(placeOf(p.score))}</span>
                <span className="score-name">
                  <strong>{p.name}</strong>
                  {note ? <span>{note}</span> : null}
                </span>
                <span className="score-points">
                  {p.score}
                  {play.phase === "points" && gain ? <span className="score-gain">+{gain}</span> : null}
                </span>
              </li>
            );
          })}
        </ol>

        <main className="bluff-main">
          <div className="bluff-top">
            <Question play={play} small={small} />
            {play.phase === "write" || play.phase === "pick" ? <Timer seconds={left} size={small ? 56 : 68} /> : null}
          </div>

          {play.phase === "write" ? (
            seated ? (
              <WriteBox key={play.number} play={play} send={send} notice={room.notice} />
            ) : (
              <div className="bluff-wait">
                <span className="bluff-wait-big">{copy.written(play.done.length, play.players.length)}</span>
                <span className="bluff-hint">{copy.writeHint(foolPoints)}</span>
              </div>
            )
          ) : null}

          {play.phase === "pick" && play.answers ? (
            <div className="bluff-pick">
              <div className="bluff-pick-head">
                <span className="bluff-hint">{seated ? copy.pickHint(foolPoints) : copy.pickedCount(play.done.length, play.players.length)}</span>
                {seated && play.myPick ? <span className="bluff-hint bluff-hint-strong">{copy.picked(Math.max(0, hereCount - play.done.length))}</span> : null}
              </div>
              <ol className={`bluff-answers${play.answers.length > 5 ? " bluff-answers-two" : ""}`}>
                {play.answers.map((a, i) => {
                  const chosen = play.myPick === a.id;
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        className={`bluff-answer bluff-choice${chosen ? " bluff-chosen" : ""}`}
                        disabled={!seated || play.myPick !== null}
                        aria-pressed={chosen}
                        onClick={() => send({ type: "pick", answer: a.id })}
                      >
                        <span className="bluff-n">{i + 1}</span>
                        <span className="bluff-text">{cap(a.text)}</span>
                        {chosen ? <span className="bluff-tag">{copy.yourPick}</span> : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {play.phase === "reveal" && play.answers ? (
            <ol className={`bluff-answers${play.answers.length > 5 ? " bluff-answers-two" : ""}`} aria-live="polite">
              {play.answers.map((a, i) => {
                const open = a.by !== undefined;
                const mine = me !== null && a.by === me;
                const owner = a.truth ? copy.truth : mine ? copy.yours : a.by ? copy.whose(byId.get(a.by)?.name ?? "?") : "";
                const picked = play.myPick === a.id;
                return (
                  <li key={a.id}>
                    <div className={`bluff-answer${open ? " bluff-open" : ""}${a.truth ? " bluff-real" : ""}${mine ? " bluff-mine" : ""}${a.fresh ? " bluff-fresh" : ""}${picked ? " bluff-picked" : ""}`}>
                      <span className="bluff-n">{i + 1}</span>
                      <span className="bluff-text">
                        {cap(a.text)}
                        {picked ? <span className="bluff-mypick">{copy.yourPick}</span> : null}
                      </span>
                      {open ? (
                        <span className="bluff-owner">
                          <span>{owner}</span>
                          {a.fooled && a.fooled.length ? <Fooled ids={a.fooled} byId={byId} /> : null}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}

          {play.phase === "points" && play.results ? (
            <div className="bluff-points">
              <ol className={`bluff-tally${ranked.length > 5 ? " bluff-tally-two" : ""}`} aria-label="Points this question">
                {[...ranked]
                  .sort((a, b) => (play.results![b.id]?.points ?? 0) - (play.results![a.id]?.points ?? 0))
                  .map((p, i) => {
                    const r = play.results![p.id] ?? { found: false, fooled: [], points: 0 };
                    const bits = [r.found ? copy.found : copy.missed, ...(r.fooled.length ? [copy.fooledNames(names(r.fooled.map(nameOf), copy.and))] : [])];
                    return (
                      <li key={p.id} className={`bluff-tally-row${r.points ? "" : " bluff-tally-none"}${p.id === me ? " bluff-tally-you" : ""}`} style={{ animationDelay: `${0.1 + i * 0.06}s` }}>
                        <Avatar player={p} size={34} />
                        <span className="bluff-tally-name">
                          <strong>{p.name}</strong>
                          <span>{bits.join(" · ")}</span>
                        </span>
                        <span className="bluff-tally-points">{r.points ? `+${r.points}` : "0"}</span>
                      </li>
                    );
                  })}
              </ol>
              <div className="bluff-next">
                {host ? (
                  <button type="button" className="btn btn-lime" onClick={() => send({ type: "next" })}>
                    {lastQuestion ? copy.last : copy.next} · {left}
                  </button>
                ) : (
                  <span className="bluff-hint bluff-hint-strong">{lastQuestion ? copy.lastIn(left) : copy.nextIn(left)}</span>
                )}
              </div>
            </div>
          ) : null}
        </main>
      </div>

      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={copy.over(play.total)}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "bluff", settings: view.playSettings.bluff })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup, Play };
