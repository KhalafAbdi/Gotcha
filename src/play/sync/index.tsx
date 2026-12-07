import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import type { SyncGroup, SyncView } from "../../../shared/play/sync.ts";
import { cleanSyncSettings, defaultSyncSettings, syncChoices, syncMaxAnswer, type SyncSettings } from "../../../shared/play/sync-settings.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./sync.css";

const icons = {
  prompts: "M4 6h16M4 12h16M4 18h10",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
};

function SyncSetup({ game, initial, players, onClose, onStart }: SetupProps<SyncSettings>) {
  const [s, setS] = useState<SyncSettings>(() => cleanSyncSettings(initial ?? defaultSyncSettings));
  return (
    <SetupSheet
      game={game}
      blurb="Everyone answers the same prompt. Score for every player who wrote what you wrote."
      players={players}
      minPlayers={3}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultSyncSettings)}
      onStart={() => onStart(cleanSyncSettings(s))}
      onClose={onClose}
    >
      <SettingRow id="sync-prompts" icon={icons.prompts} label="Prompts" hint="The last one can score double">
        <NumberSelect id="sync-prompts" value={s.prompts} options={syncChoices.prompts} onChange={(prompts) => setS({ ...s, prompts })} />
      </SettingRow>
      <SettingRow id="sync-time" icon={icons.time} label="Time to answer" hint="For each prompt">
        <NumberSelect id="sync-time" value={s.answerTime} options={syncChoices.answerTime} format={(n) => `${n} s`} onChange={(answerTime) => setS({ ...s, answerTime })} />
      </SettingRow>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Typing your answer, or who’s done on a screen without a seat. */
function Answering({ play, send, notice, info, seated }: { play: SyncView; send: (m: unknown) => void; notice: { message: string; at: number } | null; info: (id: string) => PlayerInfo; seated: boolean }) {
  const [text, setText] = useState(play.mine ?? "");
  // Back after a reload with an answer in: show it, don’t ask again.
  const [editing, setEditing] = useState(play.mine === null);
  const [sentAt, setSentAt] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const error = notice && sentAt > 0 && notice.at >= sentAt ? notice.message : null;
  const key = play.round?.key;
  const shownKey = useRef(key);

  useEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    setText("");
    setEditing(true);
  }, [key]);
  // Typing goes straight into the field; after sending, Enter on “Change it” opens it again.
  const locked = play.mine !== null && !editing && !error;
  useEffect(() => {
    if (locked) change.current?.focus();
    else field.current?.focus();
  }, [locked, key]);

  const done = (
    <div className="sync-done-row" aria-label={`${play.answered} of ${play.answering} answered`}>
      {play.players
        .filter((p) => !p.left)
        .map((p) => (
          <span key={p.id} className={`sync-done${p.answered ? " sync-done-on" : ""}`} title={info(p.id).name}>
            <Avatar player={info(p.id)} size={seated ? 34 : 56} />
          </span>
        ))}
    </div>
  );

  if (!seated) {
    return (
      <div className="sync-wait sync-wait-screen">
        <span className="sync-wait-big">Everyone is answering on their phones</span>
        <span className="sync-hint">
          {play.answered} of {play.answering} answered
        </span>
        {done}
      </div>
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    setSentAt(Date.now());
    send({ t: "answer", text: clean });
    setEditing(false);
  }

  if (locked) {
    return (
      <div className="sync-wait">
        <span className="sync-locked">
          <span className="sync-hint">Your answer</span>
          <strong>{cap(play.mine ?? "")}</strong>
        </span>
        <button
          ref={change}
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => {
            setText(play.mine ?? "");
            setEditing(true);
          }}
        >
          Change it
        </button>
        <span className="sync-hint">
          {play.answered} of {play.answering} answered
        </span>
        {done}
      </div>
    );
  }

  return (
    <form className="sync-form" onSubmit={submit}>
      <div className="sync-entry">
        <input
          ref={field}
          className="sync-field"
          value={text}
          maxLength={syncMaxAnswer}
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="send"
          aria-label="Your answer"
          placeholder="Your answer"
          aria-invalid={error ? true : undefined}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-lime sync-send" disabled={!text.trim()}>
          Send
        </button>
      </div>
      <span className={error ? "sync-error" : "sync-hint"} role={error ? "alert" : undefined}>
        {error ?? "Write what you think most people will write"}
      </span>
      {done}
    </form>
  );
}

/** One answer and who wrote it. The host taps two to merge them. */
function Group({ g, info, me, chosen, onTap }: { g: SyncGroup; info: (id: string) => PlayerInfo; me: string | null; chosen: boolean; onTap: (() => void) | null }) {
  const mine = me !== null && g.members.includes(me);
  const body = (
    <>
      <span className="sync-count">{g.members.length}</span>
      <span className="sync-group-text">
        <strong>{cap(g.text)}</strong>
        {g.also.length ? <span>also {g.also.join(", ")}</span> : null}
      </span>
      <span className="sync-who">
        {g.members.slice(0, 5).map((id) => (
          <Avatar key={id} player={info(id)} size={26} />
        ))}
        {g.members.length > 5 ? <span className="sync-more">+{g.members.length - 5}</span> : null}
      </span>
      <span className={`sync-points${g.points ? "" : " sync-points-none"}`}>+{g.points}</span>
    </>
  );
  const cls = `sync-group${g.members.length > 1 ? " sync-group-match" : ""}${mine ? " sync-group-mine" : ""}${chosen ? " sync-group-chosen" : ""}`;
  return onTap ? (
    <button type="button" className={cls} onClick={onTap} aria-pressed={chosen}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function SyncGame({ game, room, view, play, me, host, send }: PlayProps<SyncView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const s = play.settings;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const round = play.round;
  const groups = play.groups ?? [];
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => setChosen(null), [round?.key, play.phase, play.merges]);

  const title = play.phase === "over" ? "Game over" : round ? (round.bonus ? "Bonus prompt" : `Prompt ${round.index} of ${round.total}`) : "Sync";
  const line = `${s.prompts} prompts · ${s.answerTime} s each`;

  const pointsOf = (id: string) => groups.find((g) => g.members.includes(id))?.points ?? 0;
  const rows = play.players.map((p) => ({
    id: p.id,
    score: p.score,
    left: p.left,
    note: play.phase === "answer" ? (p.answered ? "answered" : "thinking") : play.phase === "reveal" ? `+${pointsOf(p.id)}` : `matched ${p.matched}`,
    hot: play.phase === "reveal" && pointsOf(p.id) > 0,
  }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const name = (id: string) => (id === me ? "you" : info(id).name);
  const synced = [...play.players].sort((a, b) => b.matched - a.matched)[0];
  const free = [...play.players].sort((a, b) => b.lone - a.lone)[0];
  const kicker = [synced && synced.matched ? `Most in sync: ${name(synced.id)}` : null, free && free.lone ? `Free thinker: ${name(free.id)}` : null]
    .filter(Boolean)
    .join(" · ");

  const myGroup = me ? groups.find((g) => g.members.includes(me)) : undefined;
  const chip =
    play.phase === "reveal"
      ? play.double
        ? { cls: "race-chip-good", text: `Everyone in sync, ×2` }
        : myGroup
          ? myGroup.points
            ? { cls: "race-chip-good", text: `${myGroup.members.length - 1} matched you, +${myGroup.points}` }
            : { cls: "race-chip-quiet", text: "Only you wrote that" }
          : seated
            ? { cls: "race-chip-bad", text: "No answer" }
            : null
      : null;
  const missing = play.phase === "reveal" ? play.players.filter((p) => !p.left && !groups.some((g) => g.members.includes(p.id))) : [];
  const chosenGroup = groups.find((g) => g.id === chosen);

  function tap(g: SyncGroup) {
    if (!chosen) setChosen(g.id);
    else if (chosen === g.id) setChosen(null);
    else send({ t: "merge", a: chosen, b: g.id });
  }

  return (
    <div className="game sync">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage sync-stage" aria-label="Sync">
          {round ? (
            <div className="sync-top">
              <div className="sync-prompt-box">
                {round.bonus ? <span className="sync-bonus">Bonus: all match, all score double</span> : null}
                <h2 className={`sync-prompt${play.phase === "reveal" ? " sync-prompt-small" : ""}`} key={round.key}>
                  {round.prompt}
                </h2>
              </div>
              {play.phase === "answer" ? <Timer seconds={left} size={58} /> : null}
            </div>
          ) : null}

          {play.phase === "answer" ? (
            <>
              <Answering play={play} send={send} notice={room.notice} info={info} seated={seated} />
              {host ? (
                <button type="button" className="btn btn-quiet btn-sm sync-host" onClick={() => send({ t: "next" })}>
                  Reveal now
                </button>
              ) : null}
            </>
          ) : play.phase === "reveal" ? (
            <>
              <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
              <div className={`sync-groups${groups.length > 6 ? " sync-groups-many" : ""}`} role="list" aria-label="Answers">
                {groups.map((g) => (
                  <div role="listitem" key={g.id}>
                    <Group g={g} info={info} me={me} chosen={chosen === g.id} onTap={host && groups.length > 1 ? () => tap(g) : null} />
                  </div>
                ))}
                {groups.length === 0 ? <p className="sync-hint sync-center">Nobody answered</p> : null}
              </div>
              {missing.length ? (
                <div className="sync-missing">
                  <span className="sync-hint">No answer</span>
                  {missing.map((p) => (
                    <Avatar key={p.id} player={info(p.id)} size={24} />
                  ))}
                </div>
              ) : null}
              {host ? (
                <div className="sync-host-row">
                  <span className="sync-hint">
                    {chosenGroup ? `Tap another answer to merge with “${cap(chosenGroup.text)}”` : groups.length > 1 ? "Same answer, different words? Tap both to merge" : ""}
                  </span>
                  <div className="sync-host-buttons">
                    {play.merges ? (
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ t: "unmerge" })}>
                        Undo merge
                      </button>
                    ) : null}
                    <button type="button" className="btn btn-lime" onClick={() => send({ t: "next" })}>
                      {round && round.index < round.total ? "Next prompt" : "See scores"}
                    </button>
                  </div>
                </div>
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
          kicker={kicker || `${s.prompts} prompts`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "sync", settings: view.playSettings.sync ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: SyncSetup, Play: SyncGame };
