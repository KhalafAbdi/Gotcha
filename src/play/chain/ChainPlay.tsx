import { useEffect, useRef, useState, type FormEvent } from "react";
import { chainPhrases } from "../../../shared/play/chain-phrases.ts";
import { maxChainText, type ChainPageView, type ChainTask, type ChainView } from "../../../shared/play/chain.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, place, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameIcon } from "../../components/GameIcon";
import { GameOver } from "../../components/GameOver";
import { useSecondsLeft } from "../../net";
import { SketchCanvas } from "../../sketch/Canvas";
import { Inks, usePen } from "../../sketch/DrawControls";
import type { PlayProps } from "../types";
import "./chain.css";
import { Drawing, packStrokes, PadTools, pageLabel, useDrawBoard, useHasInk } from "./pages";

type Props = PlayProps<ChainView>;
type Send = Props["send"];

const heart = "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z";
const tints = ["var(--yellow)", "var(--sky)", "var(--orange)", "var(--pink)", "var(--lime)", "var(--violet)"];
const tilts = [-1.6, 1.2, -0.8, 1.8, -1.2, 0.8];

export function ChainPlay({ game, room, view, play, me, host, send }: Props) {
  const left = useSecondsLeft(play.endsAt || undefined, room.serverNow);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? play.names[id] ?? "Someone";
  const player = (id: string): Pick<PlayerInfo, "name" | "color"> => byId.get(id) ?? { name: play.names[id] ?? "?", color: "#6F6A82" };

  const end = () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" });
  const task = play.task;
  const doneCount = play.progress.filter((p) => p.done).length;
  const waitingFor = play.progress.length - doneCount;
  const doing = play.stepKind === "write" ? "writing" : play.stepKind === "draw" ? "drawing" : "describing";
  const busy = play.stepKind === "write" ? "Writing" : play.stepKind === "draw" ? "Drawing" : "Thinking";

  let title: string;
  let line: string;
  if (play.phase === "play") {
    line = `Step ${play.stepNumber} of ${play.steps}`;
    if (!task) title = `Everyone’s ${doing}`;
    else if (task.done) title = "Handed in";
    else title = task.kind === "write" ? "Write something to draw" : task.kind === "draw" ? "Draw this" : "What’s this drawing?";
  } else if (play.reveal) {
    const owner = play.reveal.owner;
    title = owner === me ? "Your book" : `${name(owner)}’s book`;
    line = `Book ${play.reveal.book + 1} of ${play.reveal.books}`;
  } else {
    title = "That’s every book";
    line = "";
  }

  const ranked = play.scores
    ? view.players
        .filter((p) => play.scores![p.id] !== undefined)
        .map((p) => ({ ...p, score: play.scores![p.id] }))
        .sort((a, b) => b.score - a.score)
    : [];

  return (
    <div className="game chain">
      <GameBar game={game} title={title} line={line} onEnd={host ? end : undefined} />
      <div className="chain-body">
        <aside className="chain-side" aria-label={play.phase === "play" ? "Who’s done" : "Likes"}>
          {play.phase === "play" ? (
            <>
              <span className="chain-side-head">{waitingFor ? `Waiting for ${waitingFor}` : "Everyone’s done"}</span>
              <ol className="chain-people">
                {play.progress.map(({ id, done }) => {
                  const p = byId.get(id);
                  const away = p ? !p.connected : true;
                  return (
                    <li key={id} className={`chain-person${done ? " chain-person-done" : ""}${away ? " player-away" : ""}`}>
                      <Avatar player={player(id)} size={30} />
                      <span className="chain-person-name">{id === me ? `${name(id)} (you)` : name(id)}</span>
                      <span className="chain-person-state">{done ? "Done" : away ? "Away" : busy}</span>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <Standings play={play} ranked={ranked} players={view.players} me={me} name={name} player={player} />
          )}
        </aside>

        <main className="chain-main">
          {play.phase === "play" ? (
            task && !task.done ? (
              <Task key={`${play.stepNumber}-${task.book}`} task={task} play={play} left={left} send={send} name={name} />
            ) : (
              <div className="chain-wait">
                <Timer seconds={left} size={64} />
                <span className="chain-wait-title">{task ? (waitingFor ? `Waiting for ${waitingFor} more` : "Passing the books on") : `Everyone’s ${doing}`}</span>
                <span className="chain-wait-line">
                  {task ? "Your page goes on to the next person" : `${doneCount} of ${play.progress.length} done. Each book moves one seat on when time’s up.`}
                </span>
              </div>
            )
          ) : play.reveal ? (
            <Reveal play={play} me={me} host={host} send={send} name={name} player={player} players={view.players} />
          ) : null}
        </main>
      </div>

      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={play.likesOn ? "Every book read · most liked pages" : "Every book read"}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "chain", settings: view.playSettings.chain })}
        />
      ) : null}
    </div>
  );
}

function Standings({ play, ranked, players, me, name, player }: { play: ChainView; ranked: { id: string; score: number }[]; players: PlayerInfo[]; me: string | null; name: (id: string) => string; player: (id: string) => Pick<PlayerInfo, "name" | "color"> }) {
  const owner = play.reveal?.owner;
  const rows = play.scores ? ranked : players.map((p) => ({ id: p.id, score: 0 }));
  return (
    <>
      <span className="chain-side-head">{play.scores ? "Likes" : "Players"}</span>
      <ol className="chain-people">
        {rows.map((r) => {
          const at = ranked.findIndex((x) => x.score === r.score) + 1;
          return (
            <li key={r.id} className={`chain-person${r.id === owner ? " chain-person-owner" : ""}`}>
              {play.scores ? <span className="chain-place">{place(at)}</span> : null}
              <Avatar player={player(r.id)} size={30} />
              <span className="chain-person-name">
                {r.id === me ? `${name(r.id)} (you)` : name(r.id)}
                {r.id === owner ? <span className="chain-person-note">Their book</span> : null}
              </span>
              {play.scores ? <span className="chain-score">{r.score}</span> : null}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Task({ task, play, left, send, name }: { task: ChainTask; play: ChainView; left: number; send: Send; name: (id: string) => string }) {
  if (task.kind === "draw") return <DrawTask task={task} play={play} left={left} send={send} name={name} />;
  return <TextTask task={task} play={play} left={left} send={send} name={name} />;
}

/** Hands the page in once when time runs out, whatever is on it. */
function useTimeUp(play: ChainView, left: number, handIn: () => void) {
  const sent = useRef(false);
  const latest = useRef(handIn);
  latest.current = handIn;
  const started = useRef(false);
  if (left > 0) started.current = true;
  useEffect(() => {
    if (left === 0 && started.current && !sent.current && play.endsAt) {
      sent.current = true;
      latest.current();
    }
  }, [left, play.endsAt]);
  return sent;
}

function DrawTask({ task, play, left, send, name }: { task: ChainTask; play: ChainView; left: number; send: Send; name: (id: string) => string }) {
  const board = useDrawBoard();
  const pen = usePen();
  const inked = useHasInk(board);
  const handIn = () => send({ t: "submit", strokes: packStrokes(board.strokes) });
  const sent = useTimeUp(play, left, handIn);
  const from = task.prompt?.author ? name(task.prompt.author) : null;

  return (
    <div className="chain-task chain-task-draw">
      <div className="chain-prompt">
        <Timer seconds={left} size={56} />
        <div className="chain-prompt-text">
          <span className="chain-prompt-from">{from ? `${from} wrote` : "The book says"}</span>
          <strong>{task.prompt?.text ?? ""}</strong>
        </div>
      </div>
      <div className="chain-pad">
        <div className="chain-paper">
          <SketchCanvas board={board} label="Your drawing" pen={pen.pen} onDraw={() => {}} />
        </div>
      </div>
      <div className="chain-draw-foot">
        <div className="draw-tools chain-tools">
          <Inks pen={pen} />
          <PadTools pen={pen} board={board} />
        </div>
        <button
          type="button"
          className="btn btn-lime chain-done"
          disabled={!inked}
          onClick={() => {
            sent.current = true;
            handIn();
          }}
        >
          Done drawing
        </button>
      </div>
    </div>
  );
}

function TextTask({ task, play, left, send, name }: { task: ChainTask; play: ChainView; left: number; send: Send; name: (id: string) => string }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const writing = task.kind === "write";
  const handIn = () => {
    if (text.trim()) send({ t: "submit", text });
  };
  const sent = useTimeUp(play, left, handIn);
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sent.current = true;
    handIn();
  };
  const random = () => {
    setText(chainPhrases[Math.floor(Math.random() * chainPhrases.length)]);
  };
  const from = task.prompt?.author ? name(task.prompt.author) : "Someone";

  return (
    <form className={`chain-task ${writing ? "chain-task-write" : "chain-task-describe"}`} onSubmit={submit}>
      {writing ? (
        <div className="chain-write-head">
          <Timer seconds={left} size={64} />
          <span className="chain-write-title">The next person draws it</span>
          <span className="chain-wait-line">Weird is good. Keep it short.</span>
        </div>
      ) : (
        <>
          <div className="chain-prompt">
            <Timer seconds={left} size={56} />
            <div className="chain-prompt-text">
              <span className="chain-prompt-from">Say what you see, in a few words</span>
              <strong>{from}’s drawing</strong>
            </div>
          </div>
          <div className="chain-pad">
            <div className="chain-paper">
              <Drawing strokes={task.prompt?.strokes ?? []} label={`${from}’s drawing`} />
            </div>
          </div>
        </>
      )}
      <div className="chain-answer">
        <label htmlFor="chain-text" className="sr-only">
          {writing ? "Your line" : "What you see"}
        </label>
        <input
          ref={input}
          id="chain-text"
          className="name-input chain-input"
          value={text}
          maxLength={maxChainText}
          autoComplete="off"
          placeholder={writing ? "e.g. A goat on the roof" : "A … doing …"}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="chain-answer-buttons">
          {writing ? (
            <button type="button" className="btn btn-quiet" onClick={random}>
              Random
            </button>
          ) : null}
          <button type="submit" className="btn btn-lime" disabled={!text.trim()}>
            Done
          </button>
        </div>
      </div>
    </form>
  );
}

function Reveal({ play, me, host, send, name, player, players }: { play: ChainView; me: string | null; host: boolean; send: Send; name: (id: string) => string; player: (id: string) => Pick<PlayerInfo, "name" | "color">; players: PlayerInfo[] }) {
  const reveal = play.reveal!;
  const feed = useRef<HTMLOListElement>(null);
  const shown = reveal.pages.length;
  const owner = reveal.owner;
  const ownerHere = players.find((p) => p.id === owner)?.connected ?? false;
  const canNext = host || owner === me || !ownerHere;
  const lastPage = shown >= reveal.total;
  const lastBook = reveal.book + 1 >= reveal.books;
  const nextLabel = !lastPage ? "Show next" : lastBook ? "Finish" : "Next book";

  useEffect(() => {
    const list = feed.current;
    if (!list) return;
    if (list.scrollHeight > list.clientHeight + 1) list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
    else if (shown > 1) [...list.querySelectorAll(".chain-page")].at(-1)?.scrollIntoView({ behavior: "smooth", block: "center" });
    else window.scrollTo({ top: 0 });
  }, [shown, reveal.book]);

  return (
    <div className="chain-reveal">
      <ol ref={feed} className="chain-feed" aria-label={`${name(owner)}’s book`}>
        {reveal.pages.map((page, i) => (
          <PageItem key={`${reveal.book}-${i}`} page={page} index={i} me={me} name={name} player={player} likesOn={play.likesOn} onLike={() => send({ t: "like", book: reveal.book, page: i })} />
        ))}
        {!lastPage ? (
          <li className="chain-more" aria-hidden="true">
            {reveal.total - shown} more {reveal.total - shown === 1 ? "page" : "pages"}
          </li>
        ) : null}
      </ol>
      <div className="chain-reveal-foot">
        <span className="chain-count">
          Page {shown} of {reveal.total}
        </span>
        {canNext ? (
          <button type="button" className="btn btn-lime chain-next" onClick={() => send({ t: "next" })}>
            {nextLabel}
          </button>
        ) : (
          <span className="chain-wait-line">{name(owner)} turns the pages</span>
        )}
      </div>
    </div>
  );
}

function PageItem({ page, index, me, name, player, likesOn, onLike }: { page: ChainPageView; index: number; me: string | null; name: (id: string) => string; player: (id: string) => Pick<PlayerInfo, "name" | "color">; likesOn: boolean; onLike: () => void }) {
  const label = pageLabel(page, index, name, me);
  const canLike = likesOn && me !== null && page.author !== null && page.author !== me && !page.skipped;
  const tilt = tilts[index % tilts.length];
  return (
    <li className={`chain-page chain-page-${page.kind}${page.skipped ? " chain-page-skipped" : ""}`}>
      <div className="chain-page-head">
        {page.author ? <Avatar player={player(page.author)} size={28} /> : null}
        <span className="chain-page-who">
          <strong>{label.who}</strong> {label.verb}
        </span>
        {likesOn && page.author && !page.skipped ? (
          canLike ? (
            <button type="button" className={`chain-like${page.liked ? " chain-liked" : ""}`} aria-pressed={page.liked} aria-label={`Like ${label.who}’s page`} onClick={onLike}>
              <GameIcon path={heart} size={18} />
              {page.likes || ""}
            </button>
          ) : page.likes ? (
            <span className="chain-like chain-like-static" aria-label={`${page.likes} likes`}>
              <GameIcon path={heart} size={18} />
              {page.likes}
            </span>
          ) : null
        ) : null}
      </div>
      {page.skipped ? (
        <div className="chain-skip">Nothing here</div>
      ) : page.kind === "drawing" ? (
        <div className="chain-drawing" style={{ rotate: `${tilt}deg` }}>
          <Drawing strokes={page.strokes ?? []} label={`${label.who}’s drawing`} />
        </div>
      ) : (
        <div className="chain-text" style={{ background: tints[index % tints.length], rotate: `${tilt}deg` }}>
          {page.text}
        </div>
      )}
    </li>
  );
}
