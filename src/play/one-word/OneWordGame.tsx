import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { CardResult, Clue, OneWordView, Outcome } from "../../../shared/play/one-word.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { useSecondsLeft } from "../../net";
import type { PlayProps } from "../types";
import "./one-word.css";

const away: PlayerInfo = { id: "", name: "?", color: "#A8A3B8", connected: false };

const cardLabels: Record<CardResult, string> = { won: "Won", wrong: "Wrong guess", passed: "Passed", burned: "Lost with it" };

function outcomeLine(outcome: Outcome | null, guesser: string, guess: string | null): string {
  switch (outcome) {
    case "right":
      return `${guesser} got it`;
    case "wrong":
      return `“${guess}” is wrong`;
    case "pass":
      return `${guesser} passed`;
    case "timeout":
      return "Time’s up";
    case "left":
      return `${guesser} left`;
    default:
      return "";
  }
}

function names(list: string[]): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** The deck as 13 pips, the score, and the clock. */
function Deck({ play, left }: { play: OneWordView; left: number | null }) {
  return (
    <div className="one-word-deck">
      <ol className="one-word-pips" aria-label={`Card ${play.card + 1} of ${play.deckSize}`}>
        {play.results.map((r, i) => (
          <li
            key={i}
            className={`one-word-pip${r ? ` one-word-pip-${r}` : i === play.card && play.phase !== "over" ? " one-word-pip-now" : ""}`}
            title={r ? cardLabels[r] : i === play.card ? "This card" : "To come"}
          />
        ))}
      </ol>
      <span className="one-word-score" aria-label={`${play.score} cards won`}>
        {play.score}
        <span> / {play.deckSize}</span>
      </span>
      {left !== null ? <Timer seconds={left} size={48} /> : <span className="one-word-timer-space" />}
    </div>
  );
}

function ClueCard({ clue, player, index, show }: { clue: Clue; player: PlayerInfo; index: number; show: "all" | "kept" }) {
  const removed = clue.removed !== null && show === "all";
  return (
    <li
      className={`one-word-card${removed ? " one-word-card-out" : ""}`}
      style={{ background: removed ? undefined : player.color, animationDelay: `${index * 0.07}s`, rotate: `${[-3, 2, -1, 3, -2][index % 5]}deg` }}
    >
      <span className="one-word-card-word">{clue.text}</span>
      <span className="one-word-card-who">
        {player.name}
        {removed ? (clue.removed === "match" ? " · matched" : " · says the word") : ""}
      </span>
    </li>
  );
}

function Clues({ clues, byId, show }: { clues: Clue[]; byId: Map<string, PlayerInfo>; show: "all" | "kept" }) {
  const list = show === "kept" ? clues.filter((c) => c.removed === null) : clues;
  return (
    <ol className={`one-word-cards${list.length > 6 ? " one-word-cards-many" : ""}`} aria-label="Clues">
      {list.map((c, i) => (
        <ClueCard key={c.playerId} clue={c} player={byId.get(c.playerId) ?? away} index={i} show={show} />
      ))}
    </ol>
  );
}

function WordForm({ label, placeholder, button, onSend, extra, id }: { id: string; label: string; placeholder: string; button: string; onSend: (text: string) => void; extra?: ReactNode }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, []);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
  }
  return (
    <form className="one-word-form" onSubmit={submit}>
      <label htmlFor={id} className="one-word-label">
        {label}
      </label>
      <div className="one-word-form-row">
        <input
          ref={input}
          id={id}
          className="name-input one-word-input"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={40}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-lime" disabled={!text.trim()}>
          {button}
        </button>
      </div>
      {extra}
    </form>
  );
}

function Over({ play, byId, host, onBack, onAgain }: { play: OneWordView; byId: Map<string, PlayerInfo>; host: boolean; onBack: () => void; onAgain: () => void }) {
  const logByCard = new Map(play.log.map((l) => [l.card, l]));
  return (
    <div className="over one-word-over" role="dialog" aria-modal="true" aria-labelledby="one-word-over-title">
      <div className="over-inner one-word-over-inner">
        <span className="over-kicker">Game over · cards won together</span>
        <h1 id="one-word-over-title" className="over-title one-word-over-title">
          {play.score} <span>of {play.deckSize}</span>
        </h1>
        <p className="one-word-rating">{play.rating}</p>
        <ol className="one-word-log" aria-label="Every card">
          {play.results.map((r, i) => {
            const entry = logByCard.get(i);
            const who = entry ? byId.get(entry.guesserId)?.name ?? "Someone" : null;
            const note =
              r === "burned"
                ? "Lost with the wrong guess"
                : !entry
                  ? "Not played"
                  : entry.outcome === "right"
                    ? `${who} got it`
                    : entry.outcome === "wrong"
                      ? `${who} said “${entry.guess}”`
                      : entry.outcome === "left"
                        ? `${who} left`
                        : entry.outcome === "timeout"
                          ? `${who} ran out of time`
                          : `${who} passed`;
            return (
              <li key={i} className={`one-word-log-row one-word-log-${r ?? "none"}`} style={{ animationDelay: `${0.3 + i * 0.04}s` }}>
                <span className="one-word-log-mark" aria-label={r ? cardLabels[r] : "Not played"} />
                <span className="one-word-log-word">{entry?.word ?? "—"}</span>
                <span className="one-word-log-note">{note}</span>
              </li>
            );
          })}
        </ol>
        {host ? (
          <div className="over-actions">
            <button type="button" className="btn btn-quiet" onClick={onBack}>
              Back to games
            </button>
            <button type="button" className="btn btn-lime" onClick={onAgain}>
              Play again
            </button>
          </div>
        ) : (
          <span className="over-wait">The host picks what’s next</span>
        )}
      </div>
    </div>
  );
}

export function OneWordGame({ game, room, view, play, me, host, send }: PlayProps<OneWordView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const guesser = byId.get(play.guesserId) ?? away;
  const guesserName = play.guesserId === me ? "You" : guesser.name;
  const givers = play.clueGivers.map((id) => byId.get(id) ?? { ...away, id });
  const waiting = givers.filter((p) => p.connected && !play.cluesIn.includes(p.id) && p.id !== me);
  const inCount = play.cluesIn.filter((id) => play.clueGivers.includes(id)).length;
  const kept = play.clues.filter((c) => c.removed === null).length;
  const lastCard = play.card === play.deckSize - 1;

  function end() {
    if (confirmEnd(game.name, play.phase === "over")) room.send({ t: "end" });
  }

  const title =
    play.phase === "over"
      ? "Game over"
      : play.phase === "reveal"
        ? outcomeLine(play.outcome, guesserName, play.guess)
        : play.role === "guesser"
          ? play.phase === "clues"
            ? "You’re guessing"
            : "What’s the word?"
          : play.role === "clue"
            ? play.phase === "clues"
              ? `Write a clue for ${guesser.name}`
              : `${guesser.name} is guessing`
            : `${guesser.name} is guessing`;

  const statusOf = (p: PlayerInfo): { text: string; tone: string } => {
    if (p.id === play.guesserId) return { text: play.phase === "reveal" ? (play.outcome === "right" ? "Got it" : "Guessed") : "Guessing", tone: "guess" };
    if (!play.clueGivers.includes(p.id)) return { text: "Watching", tone: "" };
    if (play.phase === "clues") {
      if (play.cluesIn.includes(p.id)) return { text: "Clue in", tone: "in" };
      return p.connected ? { text: "Writing…", tone: "" } : { text: "Away", tone: "" };
    }
    const clue = play.clues.find((c) => c.playerId === p.id);
    if (!clue) return { text: play.phase === "guess" && play.role !== "clue" ? "Clue hidden" : "No clue", tone: "" };
    if (clue.removed === "match") return { text: "Matched", tone: "out" };
    if (clue.removed === "word") return { text: "Said the word", tone: "out" };
    return { text: "Clue kept", tone: "in" };
  };

  const timerShown = play.phase === "clues" || play.phase === "guess" ? left : null;

  return (
    <div className="game one-word">
      <GameBar game={game} title={title} line={play.phase === "over" ? undefined : `Card ${play.card + 1} of ${play.deckSize}`} onEnd={host ? end : undefined} />
      <Deck play={play} left={timerShown} />

      <div className="one-word-body">
        <main className="one-word-main">
          {play.phase === "clues" && play.role === "clue" ? (
            <div className="one-word-stack">
              <div className="one-word-secret">
                <span>The word · hidden from {guesser.name}</span>
                <strong>{play.word}</strong>
              </div>
              {play.myClue === null ? (
                <WordForm
                  key={`clue-${play.card}`}
                  id="one-word-clue"
                  label="Your one-word clue"
                  placeholder="e.g. sea"
                  button="Send clue"
                  onSend={(text) => send({ type: "clue", text })}
                  extra={<span className="one-word-hint">Matching clues cancel: think of one the others won’t</span>}
                />
              ) : (
                <div className="one-word-sent">
                  <span className="one-word-label">Your clue</span>
                  <strong>{play.myClue}</strong>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ type: "unclue" })}>
                    Change it
                  </button>
                  <span className="one-word-hint">{waiting.length ? `Waiting for ${names(waiting.map((p) => p.name))}` : "That’s everyone"}</span>
                </div>
              )}
            </div>
          ) : null}

          {play.phase === "clues" && play.role !== "clue" ? (
            <div className="one-word-center">
              <Avatar player={guesser} size={104} />
              <h2 className="one-word-big">{play.role === "guesser" ? "Don’t peek" : `${guesser.name}, look away`}</h2>
              <p className="one-word-line">{play.role === "guesser" ? "The others are writing one clue each. Matching clues get removed before you see them." : "Everyone else writes one clue on their own device."}</p>
              <span className="one-word-count">
                {inCount} of {givers.length} clues in
              </span>
            </div>
          ) : null}

          {play.phase === "guess" ? (
            <div className="one-word-stack one-word-guessing">
              {play.role === "clue" ? (
                <p className="one-word-known">
                  The word: <strong>{play.word}</strong>
                </p>
              ) : null}
              {play.clues.length ? (
                <Clues clues={play.clues} byId={byId} show={play.role === "clue" ? "all" : "kept"} />
              ) : (
                <p className="one-word-empty">{play.role === "clue" ? "No clues came in" : "Every clue was removed"}</p>
              )}
              {play.role === "clue" && kept === 0 && play.clues.length ? <p className="one-word-empty">Every clue was removed</p> : null}
              {play.role === "guesser" ? (
                <WordForm
                  key={`guess-${play.card}`}
                  id="one-word-guess"
                  label="Your guess"
                  placeholder="One go only"
                  button="Guess"
                  onSend={(text) => send({ type: "guess", text })}
                  extra={
                    <button type="button" className="btn btn-quiet btn-sm one-word-pass" onClick={() => send({ type: "pass" })}>
                      Pass: lose only this card
                    </button>
                  }
                />
              ) : (
                <p className="one-word-line">{play.role === "clue" ? "No hints out loud" : `${kept} ${kept === 1 ? "clue" : "clues"} left`}</p>
              )}
            </div>
          ) : null}

          {play.phase === "reveal" ? (
            <div className="one-word-stack one-word-reveal">
              <span className={`one-word-verdict one-word-verdict-${play.outcome === "right" ? "won" : "lost"}`}>
                {play.outcome === "right" ? "+1 card" : play.outcome === "wrong" ? (lastCard ? "Card lost" : "2 cards lost") : "Card lost"}
              </span>
              <span className="one-word-line">The word was</span>
              <strong className="one-word-word">{play.word}</strong>
              {play.clues.length ? <Clues clues={play.clues} byId={byId} show="all" /> : <p className="one-word-empty">No clues came in</p>}
              {host ? (
                <button type="button" className="btn btn-lime" onClick={() => send({ type: "next" })}>
                  {play.results.every((r) => r !== null) ? "See the score" : "Next card"}
                  {left > 0 ? ` · ${left}` : ""}
                </button>
              ) : (
                <span className="one-word-line">Next card in {left}</span>
              )}
            </div>
          ) : null}
        </main>

        <ol className="one-word-people" aria-label="Players">
          {[guesser, ...givers.filter((p) => p.id !== guesser.id)].map((p) => {
            const status = statusOf(p);
            return (
              <li key={p.id} className={`one-word-person${status.tone ? ` one-word-person-${status.tone}` : ""}${p.connected ? "" : " player-away"}`}>
                <Avatar player={p} size={30} />
                <span className="one-word-person-name">
                  <strong>{p.id === me ? `${p.name} (you)` : p.name}</strong>
                  <span>{status.text}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {play.phase === "over" ? (
        <Over
          play={play}
          byId={byId}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "one-word", settings: view.playSettings["one-word"] })}
        />
      ) : null}
    </div>
  );
}
