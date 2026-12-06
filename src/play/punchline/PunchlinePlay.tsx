import { useEffect, useState, type CSSProperties } from "react";
import type { PunchlineAnswerView, PunchlineSettings, PunchlineView } from "../../../shared/play/punchline.ts";
import { maxAnswerLength } from "../../../shared/play/punchline.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { useSecondsLeft } from "../../net";
import type { PlayProps } from "../types";
import "./punchline.css";

type Seat = PunchlineView["players"][number];
type Person = Seat & Pick<PlayerInfo, "color" | "connected">;

const cardColors = ["var(--yellow)", "var(--sky)", "var(--orange)", "var(--lime)", "var(--pink)", "var(--violet)"];
const tilts = [-1.5, 1.5, -1, 1.2, -1.2, 1];

export function PunchlinePlay({ game, room, view, play, me, host, send }: PlayProps<PunchlineView>) {
  const seconds = useSecondsLeft(play.endsAt || undefined, room.serverNow);
  const people: Person[] = play.players.map((p) => {
    const info = view.players.find((x) => x.id === p.id);
    return { ...p, color: info?.color ?? "#6F6A82", connected: info?.connected ?? false };
  });
  const byId = (id: string | undefined) => people.find((p) => p.id === id);
  const end = host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined;

  if (play.phase === "over") {
    const ranked = [...people].sort((a, b) => b.score - a.score);
    return (
      <div className="game">
        <GameBar game={game} title={game.name} line="Game over" onEnd={end} />
        <GameOver
          ranked={ranked}
          me={me}
          kicker={`Game over · ${play.rounds} ${play.rounds === 1 ? "round" : "rounds"}`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "punchline", settings: view.playSettings.punchline as PunchlineSettings })}
        />
      </div>
    );
  }

  const roundLabel = play.final ? "Final round" : `Round ${play.round} of ${play.rounds}${play.double ? " · double points" : ""}`;
  const line =
    play.phase === "write"
      ? play.final
        ? "Everyone answers the same prompt"
        : "Write your answers"
      : play.phase === "vote"
        ? play.final
          ? "Vote for your favourite"
          : `Matchup ${(play.matchup?.index ?? 0) + 1} of ${play.matchup?.count ?? 0}`
        : play.phase === "result"
          ? "The votes are in"
          : `Round ${play.round} done`;

  return (
    <div className="game pl">
      <GameBar game={game} title={roundLabel} line={line} onEnd={end} />
      <div className="pl-body">
        <Scores people={people} me={me} phase={play.phase} />
        <main className="pl-main">
          {play.phase === "write" ? <Write play={play} me={me} people={people} seconds={seconds} send={send} /> : null}
          {play.phase === "vote" || play.phase === "result" ? <Matchup play={play} byId={byId} seconds={seconds} host={host} send={send} onNext={() => send({ type: "next" })} /> : null}
          {play.phase === "tally" ? <Tally play={play} people={people} me={me} host={host} seconds={seconds} onNext={() => send({ type: "next" })} /> : null}
        </main>
      </div>
    </div>
  );
}

function Scores({ people, me, phase }: { people: Person[]; me: string | null; phase: PunchlineView["phase"] }) {
  const ranked = [...people].sort((a, b) => b.score - a.score);
  const placeOf = (p: Person) => ranked.findIndex((r) => r.score === p.score) + 1;
  const note = (p: Person) => {
    if (!p.connected) return "Away";
    if (phase === "write") return p.done ? "Answered" : "Writing…";
    if (phase === "vote") return p.done ? "Voted" : "";
    return p.roundPoints ? `+${p.roundPoints}` : "";
  };
  return (
    <ol className="scoreboard pl-scores" aria-label="Scores">
      {ranked.map((p) => (
        <li key={p.id} className={`score-row${p.done ? " score-row-won" : ""}${p.id === me ? " pl-you" : ""}${p.connected ? "" : " player-away"}`}>
          <span className="score-place">{placeOf(p)}</span>
          <Avatar player={p} size={34} />
          <span className="score-name">
            <strong>{p.id === me ? `${p.name} (you)` : p.name}</strong>
            <span>{note(p)}</span>
          </span>
          <span className="score-points">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}

function Write({ play, me, people, seconds, send }: { play: PunchlineView; me: string | null; people: Person[]; seconds: number; send: (m: unknown) => void }) {
  const mine = play.myPrompts;
  const waiting = people.filter((p) => !p.done && p.connected);
  const allIn = mine.length > 0 && mine.every((p) => p.answer !== null);

  return (
    <div className="pl-write">
      <div className="pl-top">
        <span className="pl-kicker">{mine.length ? (allIn ? "Sent" : mine.length === 1 ? "Your prompt" : "Your prompts") : "Writing"}</span>
        <Timer seconds={seconds} size={60} />
      </div>
      {mine.length ? (
        <div className={`pl-prompts pl-prompts-${mine.length}`}>
          {mine.map((p) => (
            <PromptCard key={`${play.round}-${p.key}`} k={p.key} prompt={p.prompt} answer={p.answer} onSend={(text) => send({ type: "answer", key: p.key, text })} />
          ))}
        </div>
      ) : (
        <div className="pl-center">
          <h2 className="pl-big">{me ? "Sit this one out" : "Answers are being written"}</h2>
          <p className="pl-sub">Two people get each prompt. Nobody knows who wrote what.</p>
        </div>
      )}
      <div className="pl-waiting" aria-live="polite">
        {waiting.length ? (
          <>
            <span>Waiting for</span>
            <span className="pl-faces">
              {waiting.map((p) => (
                <Avatar key={p.id} player={p} size={30} />
              ))}
            </span>
          </>
        ) : (
          <span>All in</span>
        )}
      </div>
    </div>
  );
}

function PromptCard({ k, prompt, answer, onSend }: { k: number; prompt: string; answer: string | null; onSend: (text: string) => void }) {
  const [draft, setDraft] = useState(answer ?? "");
  const [editing, setEditing] = useState(answer === null);
  useEffect(() => {
    if (answer !== null) setEditing(false);
  }, [answer]);
  const id = `pl-answer-${k}`;
  const submit = () => {
    const text = draft.trim();
    if (text) onSend(text);
  };
  return (
    <form
      className={`pl-prompt${editing ? "" : " pl-prompt-sent"}`}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h2 className="pl-prompt-text">{prompt}</h2>
      {editing ? (
        <>
          <label htmlFor={id} className="sr-only">
            Your answer to {prompt}
          </label>
          <textarea
            id={id}
            className="textarea pl-input"
            rows={2}
            maxLength={maxAnswerLength}
            value={draft}
            placeholder="Make the room laugh"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="pl-prompt-foot">
            <span className="pl-count">{maxAnswerLength - draft.length}</span>
            <button type="submit" className="btn btn-sm pl-send" disabled={!draft.trim()}>
              Send answer
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="pl-mine">“{answer}”</p>
          <div className="pl-prompt-foot">
            <span className="pl-count">Sent</span>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditing(true)}>
              Change
            </button>
          </div>
        </>
      )}
    </form>
  );
}

function Matchup({
  play,
  byId,
  seconds,
  host,
  send,
  onNext,
}: {
  play: PunchlineView;
  byId: (id: string | undefined) => Person | undefined;
  seconds: number;
  host: boolean;
  send: (m: unknown) => void;
  onNext: () => void;
}) {
  const m = play.matchup!;
  const revealed = play.phase === "result";
  const many = m.answers.length > 2;
  const best = revealed ? Math.max(...m.answers.map((a) => a.votes ?? 0)) : 0;
  const mineUp = m.answers.some((a) => a.mine) && !play.final;
  const ask = revealed
    ? resultLine(m.answers, byId)
    : m.myVote !== null
      ? "Vote sent"
      : m.canVote
        ? play.final
          ? "Tap your favourite"
          : "Which one’s funnier? Tap it"
        : mineUp
          ? "Your answer is up. Sit tight"
          : "The others are voting";

  return (
    <div className="pl-match">
      <div className="pl-top">
        <span className="pl-kicker">{revealed ? `${m.voted} ${m.voted === 1 ? "vote" : "votes"}` : `${m.voted} of ${m.voters} voted`}</span>
        <Timer seconds={seconds} size={60} />
      </div>
      <h2 className={`pl-question${many ? " pl-question-small" : ""}`} key={`${play.round}-${m.index}`}>
        {m.prompt}
      </h2>
      <ul className={`pl-cards pl-cards-${Math.min(m.answers.length, 10)}`} aria-label="Answers">
        {m.answers.map((a, i) => {
          const author = byId(a.authorId);
          const won = revealed && (a.votes ?? 0) === best && best > 0;
          const style = { "--pl-card": revealed && !won ? "var(--raised)" : cardColors[i % cardColors.length], "--pl-tilt": `${tilts[i % tilts.length]}deg` } as CSSProperties;
          const picked = m.myVote === a.key;
          const canPick = !revealed && m.canVote && m.myVote === null && !a.mine;
          return (
            <li key={a.key} className="pl-card-cell">
              <button
                type="button"
                className={`pl-card${revealed && !won ? " pl-card-lost" : ""}${picked ? " pl-card-picked" : ""}${m.myVote !== null && !picked && !revealed ? " pl-card-faded" : ""}`}
                style={style}
                disabled={!canPick}
                aria-pressed={picked}
                aria-label={canPick ? `Vote for “${a.text}”` : undefined}
                onClick={() => send({ type: "vote", key: a.key })}
              >
                <span className="pl-card-text">“{a.text}”</span>
                {revealed ? (
                  <span className="pl-card-foot">
                    <span className="pl-author">
                      {author ? <Avatar player={author} size={many ? 24 : 32} /> : null}
                      <span>
                        {author?.name ?? "Someone"}
                        {a.filler ? <em> · no answer</em> : null}
                      </span>
                    </span>
                    <span className="pl-share">{play.final ? `${a.votes ?? 0}` : `${a.share}%`}</span>
                  </span>
                ) : (
                  <span className="pl-card-foot pl-card-letter">{a.mine ? "Yours" : picked ? "Your vote" : String.fromCharCode(65 + i)}</span>
                )}
                {revealed ? (
                  <span className="pl-card-extra">
                    <span className="pl-voters">
                      {(a.voters ?? []).map((v) => {
                        const p = byId(v);
                        return p ? <Avatar key={v} player={p} size={many ? 18 : 24} /> : null;
                      })}
                    </span>
                    <span className="pl-gain">
                      {a.sweep ? <span className="pl-sweep">Clean sweep</span> : null}
                      {a.points ? `+${a.points}` : "+0"}
                    </span>
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="pl-foot">
        <span className="pl-ask">{ask}</span>
        {revealed && host ? (
          <button type="button" className="btn btn-lime btn-sm" onClick={onNext}>
            {m.index + 1 < m.count ? "Next matchup" : "See the round"}
          </button>
        ) : revealed ? (
          <span className="pl-sub">Next in {seconds}</span>
        ) : null}
      </div>
    </div>
  );
}

function resultLine(answers: PunchlineAnswerView[], byId: (id: string | undefined) => Person | undefined): string {
  const total = answers.reduce((a, b) => a + (b.votes ?? 0), 0);
  if (!total) return "No votes this time";
  const best = Math.max(...answers.map((a) => a.votes ?? 0));
  const top = answers.filter((a) => a.votes === best);
  if (top.length > 1) return "A tie";
  const name = byId(top[0].authorId)?.name ?? "Someone";
  return top[0].sweep ? `${name} swept it` : top[0].mine ? "You took it" : `${name} takes it`;
}

function Tally({ play, people, me, host, seconds, onNext }: { play: PunchlineView; people: Person[]; me: string | null; host: boolean; seconds: number; onNext: () => void }) {
  const ranked = [...people].sort((a, b) => b.roundPoints - a.roundPoints || b.score - a.score);
  const last = play.round >= play.rounds;
  const top = [...people].sort((a, b) => b.score - a.score);
  const leader = top.length > 1 && top[0].score > top[1].score ? top[0] : undefined;
  return (
    <div className="pl-tally">
      <div className="pl-top">
        <span className="pl-kicker">Points this round</span>
        <Timer seconds={seconds} size={60} />
      </div>
      <h2 className="pl-big">{last ? "That’s the last round" : leader ? `${leader.id === me ? "You lead" : `${leader.name} leads`}` : `Round ${play.round} done`}</h2>
      <ol className={`pl-tally-list${ranked.length > 5 ? " pl-tally-two" : ""}`} aria-label="Points this round">
        {ranked.map((p, i) => (
          <li key={p.id} className={`tally-row${p.id === me ? " tally-you" : ""}${p.roundPoints ? "" : " tally-none"}`} style={{ animationDelay: `${i * 0.05}s` }}>
            <Avatar player={p} size={32} />
            <span className="tally-name">
              {p.id === me ? "You" : p.name} <span className="tally-note">· {p.score} total</span>
            </span>
            <span className="tally-points">+{p.roundPoints}</span>
          </li>
        ))}
      </ol>
      <div className="pl-foot">
        {host ? (
          <button type="button" className="btn btn-lime" onClick={onNext}>
            {last ? "See who won" : "Next round"}
          </button>
        ) : (
          <span className="pl-sub">{last ? "The winner in" : "Next round in"} {seconds}</span>
        )}
      </div>
    </div>
  );
}
