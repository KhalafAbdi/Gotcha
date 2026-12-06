import { useState, type CSSProperties, type FormEvent } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { agentsTeamNames, clueProblem, maxClueNumber, otherTeam, type AgentsCard, type AgentsClue, type AgentsKind, type AgentsTeam, type AgentsView } from "../../../shared/play/agents.ts";
import { Avatar, Timer } from "../../components/bits";
import { GameBar, confirmEnd } from "../../components/GameBar";
import { GameIcon } from "../../components/GameIcon";
import { GameOver } from "../../components/GameOver";
import { useSecondsLeft } from "../../net";
import type { PlayProps } from "../types";
import "./agents.css";

const teamColor: Record<AgentsTeam, string> = { a: "#FF4FA3", b: "#4CC9F0" };
const both = ["a", "b"] as const;
const kindName: Record<AgentsKind, string> = { a: "pink", b: "blue", none: "nobody’s", trap: "the trap" };

const title = (w: string) => (w ? w[0].toLocaleUpperCase() + w.slice(1) : w);

type Players = Map<string, PlayerInfo>;
const unknown = (id: string): PlayerInfo => ({ id, name: "Someone", color: "#6f6a82", connected: false });

export function AgentsPlay({ game, room, view, play, me, host, send }: PlayProps<AgentsView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const players: Players = new Map(view.players.map((p) => [p.id, p]));
  const who = (id: string) => players.get(id) ?? unknown(id);
  const myTeam = play.you.team;
  const turnName = agentsTeamNames[play.turn];
  const ourTurn = myTeam === play.turn;
  const guessing = play.phase === "guess" && ourTurn && !play.you.spymaster && me !== null;
  const giving = play.phase === "clue" && ourTurn && play.you.spymaster;
  const over = play.phase === "over";

  function end() {
    if (confirmEnd(game.name, over)) room.send({ t: "end" });
  }

  const roundLine = play.rounds > 1 ? `Round ${play.round} of ${play.rounds}` : "";
  const [barTitle, barLine] =
    play.phase === "teams"
      ? ["Teams", host ? "Swap people and pick spymasters, then start" : "The host starts when the teams look right"]
      : play.phase === "clue"
        ? [giving ? "Your clue" : `${turnName}’s spymaster is thinking`, play.you.spymaster ? "Only spymasters see the colours" : myTeam ? `You’re on ${agentsTeamNames[myTeam]}` : roundLine]
        : play.phase === "guess"
          ? [ourTurn ? (play.you.spymaster ? "Your team is guessing" : "Your turn to guess") : `${turnName} is guessing`, play.you.spymaster ? "Keep a straight face" : myTeam ? `You’re on ${agentsTeamNames[myTeam]}` : roundLine]
          : [play.winner ? `${agentsTeamNames[play.winner]} wins${play.rounds > 1 ? " the round" : ""}` : "No winner this round", play.why];

  const ranked = both
    .map((t) => ({ id: t, name: `${agentsTeamNames[t]} team`, color: teamColor[t], connected: true, score: play.scores[t] }))
    .sort((x, y) => y.score - x.score);

  return (
    <div className="game agents" style={{ "--agents-turn": teamColor[play.turn] } as CSSProperties}>
      <GameBar game={game} title={barTitle} line={barLine} onEnd={host ? end : undefined} />

      {play.phase === "teams" ? (
        <TeamScreen play={play} me={me} host={host} who={who} send={send} />
      ) : (
        <div className="agents-body">
          <div className="agents-main">
            <Banner play={play} seconds={left} giving={giving} />
            <Grid play={play} me={me} canPick={guessing} who={who} send={send} />
            <div className="agents-actions">
              {giving ? (
                <ClueForm play={play} send={send} />
              ) : guessing ? (
                <GuessBar play={play} me={me!} send={send} />
              ) : play.phase === "roundOver" ? (
                host ? (
                  <button type="button" className="btn btn-lime" onClick={() => send({ t: "next" })}>
                    {play.round >= play.rounds ? "See who won" : "Next round"}
                  </button>
                ) : (
                  <span className="agents-note">The host starts the next round</span>
                )
              ) : (
                <span className="agents-note">
                  {play.phase === "clue"
                    ? ourTurn
                      ? "Wait for your spymaster’s clue"
                      : `${turnName}’s spymaster is picking a clue`
                    : play.you.spymaster && ourTurn
                      ? "Your team is guessing. No hints"
                      : `${turnName} is guessing. Listen in`}
                </span>
              )}
            </div>
          </div>
          <aside className="agents-side">
            {both.map((t) => (
              <TeamBlock key={t} team={t} play={play} me={me} who={who} />
            ))}
            <ClueLog log={play.log} />
          </aside>
        </div>
      )}

      {over ? (
        <GameOver
          ranked={ranked}
          me={myTeam}
          kicker={
            play.rounds > 1
              ? `Game over · ${play.rounds} rounds · Pink won ${play.scores.a}, Blue won ${play.scores.b}`
              : play.why || "Game over"
          }
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "agents", settings: view.playSettings.agents })}
        />
      ) : null}
    </div>
  );
}

function Banner({ play, seconds, giving }: { play: AgentsView; seconds: number; giving: boolean }) {
  const team = agentsTeamNames[play.turn];
  const timer = play.endsAt !== undefined && (play.phase === "clue" || play.phase === "guess");
  let main;
  if (play.phase === "roundOver") {
    main = (
      <span className="agents-banner-text">
        {play.winner ? `${agentsTeamNames[play.winner]} wins` : "No winner"}
        <small>{play.why}</small>
      </span>
    );
  } else if (play.phase === "guess" && play.clue) {
    main = (
      <span className="agents-banner-text">
        <span className="agents-clue-word">{play.clue.word}</span>
        <span className="agents-clue-number">{play.clue.number}</span>
        <small>
          {play.guessesLeft} {play.guessesLeft === 1 ? "guess" : "guesses"} left
        </small>
      </span>
    );
  } else {
    main = <span className="agents-banner-text">{giving ? "Give your team a clue" : `${team}’s clue is coming`}</span>;
  }
  const tone = play.phase === "roundOver" ? (play.winner ?? "none") : play.turn;
  return (
    <div className={`agents-banner agents-banner-${tone}`} role="status">
      {timer ? <Timer seconds={seconds} size={46} /> : null}
      {main}
      {play.phase !== "roundOver" ? (
        <span className="agents-banner-score" aria-label={`Pink has ${play.left.a} left, Blue has ${play.left.b} left`}>
          <span className="agents-dot agents-dot-a" />
          {play.left.a}
          <span className="agents-dot agents-dot-b" />
          {play.left.b}
        </span>
      ) : null}
    </div>
  );
}

function Grid({ play, me, canPick, who, send }: { play: AgentsView; me: string | null; canPick: boolean; who: (id: string) => PlayerInfo; send: (m: unknown) => void }) {
  const mine = me ? play.cards.findIndex((c) => c.picks.includes(me)) : -1;
  return (
    <div className="agents-frame">
      <div className={`agents-grid${play.you.spymaster && (play.phase === "clue" || play.phase === "guess") ? " agents-grid-key" : ""}`}>
        {play.cards.map((card, i) => (
          <Card key={i} card={card} index={i} picked={i === mine} canPick={canPick && !card.revealed} roundOver={play.phase === "roundOver" || play.phase === "over"} who={who} send={send} />
        ))}
      </div>
    </div>
  );
}

function Card({ card, index, picked, canPick, roundOver, who, send }: { card: AgentsCard; index: number; picked: boolean; canPick: boolean; roundOver: boolean; who: (id: string) => PlayerInfo; send: (m: unknown) => void }) {
  const fit = Math.min(1, 7 / Math.max(card.word.length, 1));
  const state = card.revealed ? "open" : card.kind ? "known" : "hidden";
  const cls = ["agents-card", `agents-card-${state}`, card.kind ? `agents-kind-${card.kind}` : "", card.picks.length ? "agents-card-picked" : "", picked ? "agents-card-mine" : "", roundOver && !card.revealed ? "agents-card-late" : ""]
    .filter(Boolean)
    .join(" ");
  const label = card.revealed
    ? `${card.word}, ${kindName[card.kind!]}`
    : picked
      ? `Open ${card.word}`
      : canPick
        ? `Pick ${card.word}`
        : card.kind
          ? `${card.word}, ${kindName[card.kind]}`
          : card.word;
  return (
    <button type="button" className={cls} style={{ "--agents-fit": fit } as CSSProperties} disabled={!canPick} aria-label={label} onClick={() => send({ t: "pick", index })}>
      <span className="agents-word">{title(card.word)}</span>
      {card.picks.length ? (
        <span className="agents-picks" aria-hidden="true">
          {card.picks.slice(0, 4).map((id) => (
            <Avatar key={id} player={who(id)} size={28} />
          ))}
        </span>
      ) : null}
      {picked ? <span className="agents-again">Tap again to open</span> : null}
    </button>
  );
}

function ClueForm({ play, send }: { play: AgentsView; send: (m: unknown) => void }) {
  const [word, setWord] = useState("");
  const [n, setN] = useState(1);
  const [tried, setTried] = useState(false);
  const problem = clueProblem(
    word.trim(),
    play.cards.map((c) => c.word),
    play.cards.map((c) => c.revealed),
  );
  function give(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (problem) return;
    send({ t: "clue", word: word.trim(), number: n });
  }
  const left = play.left[play.turn];
  return (
    <form className="agents-clue-form" onSubmit={give}>
      <label className="sr-only" htmlFor="agents-clue">
        Your clue
      </label>
      <input
        id="agents-clue"
        className="agents-input"
        value={word}
        maxLength={24}
        autoComplete="off"
        placeholder="One word"
        onChange={(e) => setWord(e.target.value.replace(/\s/g, ""))}
      />
      <div className="agents-stepper" role="group" aria-label="How many words">
        <button type="button" className="agents-round" aria-label="Fewer words" disabled={n <= 1} onClick={() => setN(n - 1)}>
          −
        </button>
        <span className="agents-count" aria-live="polite">
          {n}
        </span>
        <button type="button" className="agents-round" aria-label="More words" disabled={n >= Math.min(maxClueNumber, Math.max(1, left))} onClick={() => setN(n + 1)}>
          +
        </button>
      </div>
      <button type="submit" className="btn btn-lime" disabled={!word.trim()}>
        Give clue
      </button>
      {tried && problem && word.trim() ? <span className="agents-form-problem">{problem}</span> : null}
    </form>
  );
}

function GuessBar({ play, me, send }: { play: AgentsView; me: string; send: (m: unknown) => void }) {
  const mine = play.cards.findIndex((c) => c.picks.includes(me));
  return (
    <div className="agents-guess-bar">
      {mine >= 0 ? (
        <>
          <button type="button" className="btn btn-lime" onClick={() => send({ t: "open", index: mine })}>
            Open {title(play.cards[mine].word)}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ t: "unpick" })}>
            Unpick
          </button>
        </>
      ) : (
        <span className="agents-note">Tap a word to pick it, then agree and open it</span>
      )}
      <button type="button" className="btn btn-quiet btn-sm" disabled={play.guessesMade === 0} onClick={() => send({ t: "pass" })}>
        End turn
      </button>
    </div>
  );
}

function TeamBlock({ team, play, me, who }: { team: AgentsTeam; play: AgentsView; me: string | null; who: (id: string) => PlayerInfo }) {
  const active = play.turn === team && (play.phase === "clue" || play.phase === "guess");
  const ids = [...play.teams[team]].sort((x, y) => Number(y === play.spymasters[team]) - Number(x === play.spymasters[team]));
  const roundOver = play.phase === "roundOver" || play.phase === "over";
  return (
    <section className={`agents-team agents-team-${team}${active ? " agents-team-active" : ""}`} aria-label={`${agentsTeamNames[team]} team`}>
      <header className="agents-team-head">
        <span className={`agents-dot agents-dot-${team}`} />
        <strong>{agentsTeamNames[team]}</strong>
        <span className="agents-team-left">{roundOver ? (play.rounds > 1 ? `${play.scores[team]} won` : "") : `${play.left[team]} left`}</span>
      </header>
      <ol className="agents-members">
        {ids.map((id) => {
          const p = who(id);
          const spy = play.spymasters[team] === id;
          const gain = play.gained[id];
          return (
            <li key={id} className={`agents-member${p.connected ? "" : " player-away"}${id === me ? " agents-member-you" : ""}`}>
              <Avatar player={p} size={28} />
              <span className="agents-member-name">
                <strong>{p.name}</strong>
                <span>{[spy ? "Spymaster" : null, id === me ? "You" : null, p.connected ? null : "Away"].filter(Boolean).join(" · ")}</span>
              </span>
              {roundOver && gain !== undefined ? <span className={gain ? "agents-gain" : "agents-gain agents-gain-none"}>{gain ? `+${gain}` : "0"}</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ClueLog({ log }: { log: AgentsClue[] }) {
  if (log.length === 0) return null;
  return (
    <section className="agents-log" aria-label="Clues so far">
      <h2>Clues</h2>
      <ol>
        {[...log].reverse().map((c, i) => (
          <li key={log.length - i} className={`agents-log-row agents-log-${c.team}`}>
            {c.timedOut ? (
              <span className="agents-log-clue agents-log-quiet">{agentsTeamNames[c.team]} ran out of time</span>
            ) : (
              <>
                <span className="agents-log-clue">
                  {c.word} <b>{c.number}</b>
                </span>
                <span className="agents-log-opened">
                  {c.opened.map((o, j) => (
                    <span key={j} className={`agents-log-word agents-kind-${o.kind}`}>
                      {o.word}
                    </span>
                  ))}
                </span>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

const swapIcon = "M7 7h13l-4-4M17 17H4l4 4";
const eyeIcon = "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";

function TeamScreen({ play, me, host, who, send }: { play: AgentsView; me: string | null; host: boolean; who: (id: string) => PlayerInfo; send: (m: unknown) => void }) {
  const problem = both.map((t) => (play.teams[t].length < 2 ? `${agentsTeamNames[t]} needs at least 2 players` : !play.spymasters[t] ? `${agentsTeamNames[t]} needs a spymaster` : null)).find(Boolean);
  return (
    <div className="agents-setup">
      <p className="agents-setup-line">
        {play.rounds > 1 ? `Round ${play.round} of ${play.rounds} · ` : ""}
        {agentsTeamNames[play.startTeam]} starts and has 9 words to find. Spymasters see the key and give the clues.
      </p>
      <div className="agents-setup-teams">
        {both.map((t) => (
          <section key={t} className={`agents-setup-team agents-team-${t}`} aria-label={`${agentsTeamNames[t]} team`}>
            <header className="agents-setup-head">
              <span className={`agents-dot agents-dot-${t}`} />
              <h2>{agentsTeamNames[t]}</h2>
              <span>{play.teams[t].length} players</span>
            </header>
            <ol className="agents-setup-list">
              {play.teams[t].map((id) => {
                const p = who(id);
                const spy = play.spymasters[t] === id;
                const can = host || id === me;
                return (
                  <li key={id} className={`agents-setup-row${spy ? " agents-setup-spy" : ""}${p.connected ? "" : " player-away"}`}>
                    <Avatar player={p} size={36} />
                    <span className="agents-member-name">
                      <strong>{id === me ? `${p.name} (you)` : p.name}</strong>
                      <span>{spy ? "Spymaster" : "Guesser"}</span>
                    </span>
                    {can && !spy ? (
                      <button type="button" className="agents-tool" aria-label={`Make ${p.name} ${agentsTeamNames[t]}’s spymaster`} title="Make spymaster" onClick={() => send({ t: "spymaster", player: id })}>
                        <GameIcon path={eyeIcon} size={20} />
                      </button>
                    ) : null}
                    {can ? (
                      <button type="button" className="agents-tool" aria-label={`Move ${p.name} to ${agentsTeamNames[otherTeam(t)]}`} title={`Move to ${agentsTeamNames[otherTeam(t)]}`} onClick={() => send({ t: "team", player: id, team: otherTeam(t) })}>
                        <GameIcon path={swapIcon} size={20} />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      <div className="agents-setup-foot">
        {host ? (
          <>
            <span className={problem ? "agents-note agents-note-bad" : "agents-note"}>{problem ?? "Teams look good"}</span>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ t: "shuffle" })}>
              Shuffle
            </button>
            <button type="button" className="btn btn-lime" disabled={!!problem} onClick={() => send({ t: "start" })}>
              Start round
            </button>
          </>
        ) : (
          <span className="agents-note">{me ? "Use the buttons on your row to switch team or be spymaster" : "Waiting for the host"}</span>
        )}
      </div>
    </div>
  );
}
