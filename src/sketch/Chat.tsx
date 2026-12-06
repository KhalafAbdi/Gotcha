import { useEffect, useRef, useState, type FormEvent } from "react";
import { maxChatLength, type RoomView } from "../../shared/protocol.ts";
import type { SketchView } from "../../shared/sketch.ts";
import type { useRoom } from "../net";

interface Props {
  room: ReturnType<typeof useRoom>;
  view: RoomView;
  game: SketchView;
}

/** Guesses and chat. Type the word to guess it; enmer-style notes say who got it. */
export function Chat({ room, view, game }: Props) {
  const [text, setText] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const me = view.you.playerId;
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const last = view.chat[view.chat.length - 1]?.id;
  const guessing = me !== null && game.phase === "drawing" && me !== game.drawerId && !game.guessed.includes(me);
  const knows = me !== null && game.phase === "drawing" && !guessing;

  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);

  function send(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    room.send({ t: "chat", text: clean });
    setText("");
  }

  const placeholder = me === null ? "Join with a name to chat" : guessing ? "Type your guess" : knows ? "Chat, no spoilers" : "Say something";

  return (
    <section className="chat" aria-label="Chat">
      <ol ref={list} className="chat-list" aria-live="polite">
        {view.chat.length === 0 ? <li className="chat-line chat-system">Guesses go here. Type the word to score</li> : null}
        {view.chat.map((line) => {
          const who = line.playerId ? byId.get(line.playerId) : undefined;
          if (line.kind !== "chat") {
            return (
              <li key={line.id} className={`chat-line chat-${line.kind}`}>
                {line.text}
              </li>
            );
          }
          return (
            <li key={line.id} className={line.insiders ? "chat-line chat-insider" : "chat-line"}>
              <strong style={{ color: who?.color }}>{who?.name ?? "Someone"}</strong> {line.text}
            </li>
          );
        })}
      </ol>
      <form className="chat-form" onSubmit={send}>
        <label htmlFor="chat-input" className="sr-only">
          {guessing ? "Your guess" : "Chat"}
        </label>
        <input
          id="chat-input"
          className="chat-input"
          value={text}
          maxLength={maxChatLength}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={me === null}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-lime btn-sm" disabled={!text.trim()}>
          {guessing ? "Guess" : "Send"}
        </button>
      </form>
    </section>
  );
}
