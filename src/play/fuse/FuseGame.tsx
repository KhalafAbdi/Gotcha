import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { fuseMaxDraft, fuseSpread, type FuseView } from "../../../shared/play/fuse.ts";
import { Avatar } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { useSecondsLeft } from "../../net";
import type { PlayProps } from "../types";
import "./fuse.css";

const sendEveryMs = 120;
const heart = "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z";
const away = { name: "?", color: "#6f6a82" };

function cleanDraft(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[^\p{L}]/gu, "").slice(0, fuseMaxDraft);
}

/** The word with the chunk picked out. */
function Marked({ word, chunk }: { word: string; chunk: string }) {
  const i = chunk ? word.indexOf(chunk) : -1;
  if (i < 0) return <>{word}</>;
  return (
    <>
      {word.slice(0, i)}
      <mark className="fuse-mark">{chunk}</mark>
      {word.slice(i + chunk.length)}
    </>
  );
}

function Hearts({ lives, max }: { lives: number; max: number }) {
  return (
    <span className="fuse-hearts" aria-label={`${lives} ${lives === 1 ? "life" : "lives"}`}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" className={i < lives ? "fuse-heart fuse-heart-on" : "fuse-heart"} aria-hidden="true">
          <path d={heart} />
        </svg>
      ))}
    </span>
  );
}

function Bomb({ boom }: { boom: boolean }) {
  return boom ? (
    <svg className="fuse-burst" viewBox="0 0 200 200" aria-hidden="true">
      <polygon points="100,4 122,62 186,40 146,94 196,128 132,134 142,196 100,152 58,196 68,134 4,128 54,94 14,40 78,62" />
    </svg>
  ) : (
    <svg className="fuse-bomb-art" viewBox="0 0 200 200" aria-hidden="true">
      <path className="fuse-wick" d="M128 44 C 140 24, 160 22, 170 14" />
      <circle className="fuse-spark" cx="172" cy="12" r="9" />
      <rect className="fuse-cap" x="108" y="34" width="34" height="26" rx="6" transform="rotate(35 125 47)" />
      <circle className="fuse-shell" cx="100" cy="110" r="82" />
      <path className="fuse-shine" d="M44 96 A 58 58 0 0 1 82 52" />
    </svg>
  );
}

export function FuseGame({ game, room, view, play, me, host }: PlayProps<FuseView>) {
  const left = useSecondsLeft(play.phaseEndsAt, room.serverNow);
  const now = room.serverNow();
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const lastSent = useRef({ at: 0, text: "" });
  const pending = useRef<number | undefined>(undefined);

  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string) => byId.get(id) ?? { id, connected: false, ...away };
  const nameOf = (id: string) => (id === me ? "You" : info(id).name);
  const mine = me ? play.players.find((p) => p.id === me) : undefined;
  const myTurn = play.phase === "play" && me !== null && play.turn === me;
  const holder = info(play.turn);
  const s = play.settings;
  const turnKey = `${play.turn}:${play.turnStartedAt}`;

  function sendDraft(text: string) {
    window.clearTimeout(pending.current);
    const wait = sendEveryMs - (Date.now() - lastSent.current.at);
    const go = () => {
      if (text === lastSent.current.text) return;
      lastSent.current = { at: Date.now(), text };
      room.send({ t: "move", move: { t: "type", text } });
    };
    if (wait <= 0) go();
    else pending.current = window.setTimeout(go, wait);
  }

  useEffect(() => {
    setDraft("");
    window.clearTimeout(pending.current);
    lastSent.current = { at: 0, text: "" };
    if (myTurn) input.current?.focus();
  }, [turnKey, myTurn]);

  useEffect(() => () => window.clearTimeout(pending.current), []);

  function type(value: string) {
    const text = cleanDraft(value);
    setDraft(text);
    sendDraft(text);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!myTurn || !draft) return;
    window.clearTimeout(pending.current);
    room.send({ t: "move", move: { t: "word", word: draft } });
    setDraft("");
    lastSent.current = { at: Date.now(), text: "" };
    input.current?.focus();
  }

  const shown = myTurn ? draft : play.phase === "play" ? play.draft : "";
  const missRecent = play.miss && play.phase === "play" && play.miss.by === play.turn && now - play.miss.at < 4000;
  const bonusRecent = play.bonus && now - play.bonus.at < 4000;
  const boomBy = play.boom ? info(play.boom.by) : null;

  const title =
    play.phase === "over"
      ? "Game over"
      : play.phase === "ready"
        ? "Get ready"
        : play.phase === "boom" && play.boom && boomBy
          ? `Boom. ${play.boom.by === me ? "You" : boomBy.name} ${play.boom.out ? (play.boom.by === me ? "are out" : "is out") : play.boom.by === me ? "lose a life" : "loses a life"}`
          : myTurn
            ? "Your turn, quick"
            : `${holder.name} has the bomb`;
  const line = `${s.lives} ${s.lives === 1 ? "life" : "lives"} · fuse ${s.minFuse}–${s.minFuse + fuseSpread[s.mode]} s${s.mode === "turn" ? " each turn" : ""}`;

  const note = missRecent && play.miss
    ? play.miss.by === me
      ? `“${play.miss.word}”: ${play.miss.reason.toLowerCase()}`
      : `${info(play.miss.by).name} tried “${play.miss.word}”: ${play.miss.reason.toLowerCase()}`
    : bonusRecent && play.bonus
      ? play.bonus.by === me
        ? "Every letter used: a life back"
        : `${info(play.bonus.by).name} used every letter: a life back`
      : myTurn
        ? `Any word with “${play.chunk.toUpperCase()}” in it`
        : play.phase === "ready" && play.turn === me
          ? "You go first"
          : "";

  const n = play.players.length;
  const angleOf = (i: number) => -90 + (360 / n) * i;
  const holderIndex = play.players.findIndex((p) => p.id === play.turn);
  const ranked = play.players
    .map((p) => ({ ...info(p.id), score: p.score }))
    .sort((a, b) => b.score - a.score);

  const draftSize = `min(6cqw, ${(56 / Math.max(shown.length, 1) / 0.62).toFixed(2)}cqw)`;

  return (
    <div className="game fuse">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />

      <div className="fuse-body">
        <div className="fuse-arena">
          <div className={`fuse-ring${play.phase === "boom" ? " fuse-ring-boom" : ""}`}>
            <div className={`fuse-core${myTurn ? " fuse-core-mine" : ""}`}>
              <Bomb boom={play.phase === "boom"} />
              <div className="fuse-core-text">
                {play.phase === "ready" ? (
                  <span className="fuse-count" key={left}>
                    {Math.max(1, left)}
                  </span>
                ) : play.phase === "boom" ? (
                  <span className="fuse-boom-word">Boom</span>
                ) : (
                  <>
                    <span className="fuse-contains">Contains</span>
                    <span className="fuse-chunk" key={play.chunk}>
                      {play.chunk}
                    </span>
                  </>
                )}
              </div>
            </div>

            {play.phase === "play" && holderIndex >= 0 ? (
              <span className="fuse-pointer" style={{ transform: `rotate(${angleOf(holderIndex)}deg)` }} aria-hidden="true">
                <span />
              </span>
            ) : null}

            <div className="fuse-draft" aria-live="off" style={{ fontSize: draftSize }}>
              {play.phase === "play" ? (
                shown ? (
                  <span key={turnKey}>
                    <Marked word={shown} chunk={play.chunk} />
                  </span>
                ) : missRecent && play.miss ? (
                  <span className="fuse-draft-miss" key={play.miss.at}>
                    {play.miss.word}
                  </span>
                ) : (
                  <span className="fuse-draft-empty">{myTurn ? "type your word" : `${holder.name} is thinking`}</span>
                )
              ) : play.phase === "boom" && play.boom ? (
                <span className="fuse-draft-empty">
                  nobody got <Marked word={play.boom.chunk} chunk={play.boom.chunk} />
                </span>
              ) : null}
            </div>

            <ol className="fuse-seats" aria-label="Players">
              {play.players.map((p, i) => {
                const a = (angleOf(i) * Math.PI) / 180;
                const style: CSSProperties = { left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` };
                const who = info(p.id);
                const turn = p.id === play.turn && play.phase === "play";
                const blown = play.phase === "boom" && play.boom?.by === p.id;
                return (
                  <li
                    key={p.id}
                    className={`fuse-seat${turn ? " fuse-seat-turn" : ""}${p.out ? " fuse-seat-out" : ""}${p.left ? " player-away" : ""}${blown ? " fuse-seat-blown" : ""}${p.id === me ? " fuse-seat-you" : ""}`}
                    style={style}
                  >
                    <Avatar player={who} size={48} />
                    <span className="fuse-seat-name">{p.id === me ? "You" : who.name}</span>
                    {p.out ? <span className="fuse-seat-note">{p.left ? "Left" : "Out"}</span> : <Hearts lives={p.lives} max={s.lives} />}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <section className="fuse-side" aria-label="Your word">
          <div className="fuse-play">
            {mine && !mine.out ? (
              <form className="fuse-form" onSubmit={submit}>
                <label htmlFor="fuse-word" className="fuse-label">
                  {myTurn ? "Your turn" : play.phase === "boom" ? "Wait for the next bomb" : play.phase === "ready" ? "Get ready" : `Waiting for ${holder.name}`}
                </label>
                <div className="fuse-form-row">
                  <input
                    id="fuse-word"
                    ref={input}
                    className={`fuse-input${missRecent && play.miss?.by === me ? " fuse-input-miss" : ""}`}
                    value={myTurn ? draft : ""}
                    onChange={(e) => type(e.target.value)}
                    disabled={!myTurn}
                    placeholder={myTurn ? `A word with ${play.chunk.toUpperCase()}` : "Wait for the bomb"}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    maxLength={fuseMaxDraft}
                  />
                  <button type="submit" className="btn btn-lime fuse-send" disabled={!myTurn || !draft}>
                    Send
                  </button>
                </div>
              </form>
            ) : (
              <p className="fuse-watch">{mine?.out ? "You’re out. Cheer on the rest" : "Watching. Everyone types on their own device"}</p>
            )}
            <p key={missRecent && play.miss ? play.miss.at : "note"} className={`fuse-note${missRecent ? " fuse-note-bad" : bonusRecent ? " fuse-note-good" : ""}`} role="status">
              {note}
            </p>
          </div>

          {play.myLetters && mine && !mine.out ? (
            <div className="fuse-letters-box">
              <span className="fuse-side-head">Use every letter for a life back</span>
              <div className="fuse-letters">
                {[...play.alphabet].map((ch) => (
                  <span key={ch} className={play.myLetters?.includes(ch) ? "fuse-letter fuse-letter-on" : "fuse-letter"}>
                    {ch}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="fuse-log-box">
            <span className="fuse-side-head">
              Words so far <span className="fuse-count-small">{play.usedCount}</span>
            </span>
            {play.log.length ? (
              <ol className="fuse-log">
                {play.log.map((entry) => (
                  <li key={`${entry.word}`} className="fuse-log-row">
                    <Avatar player={info(entry.by)} size={24} />
                    <span className="fuse-log-name">{nameOf(entry.by)}</span>
                    <span className="fuse-log-word">
                      <Marked word={entry.word} chunk={entry.chunk} />
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="fuse-empty">Nothing yet</p>
            )}
          </div>
        </section>
      </div>

      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={`Last one standing · ${play.usedCount} ${play.usedCount === 1 ? "word" : "words"} played`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "fuse", settings: view.playSettings.fuse ?? s })}
        />
      ) : null}
    </div>
  );
}
