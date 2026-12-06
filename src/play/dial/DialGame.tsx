import { useEffect, useRef, useState, type FormEvent } from "react";
import { maxClueLength, type DialView, type Side } from "../../../shared/play/dial.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { useSecondsLeft } from "../../net";
import type { PlayProps } from "../types";
import { DialFace } from "./DialFace";
import "./dial.css";

const teamLooks = [
  { name: "Orange", color: "var(--orange)" },
  { name: "Violet", color: "var(--violet)" },
];

const unknown: PlayerInfo = { id: "", name: "Someone", color: "#A8A3B8", connected: false };

/** Sends dial moves at most this often while dragging. */
const sendEvery = 60;

export function DialGame({ game, room, view, play, me, host, send }: PlayProps<DialView>) {
  const left = useSecondsLeft(play.endsAt ?? undefined, room.serverNow);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const who = (id: string | null) => (id ? (byId.get(id) ?? unknown) : unknown);
  const nameOf = (id: string | null) => (id === me ? "You" : who(id).name);
  const teamName = (t: number) => (play.solo ? "Team" : teamLooks[t].name);
  const reader = play.readerId;
  const readerName = nameOf(reader);
  const iRead = me !== null && me === reader;
  const myTeam = play.myTeam;
  const onActive = myTeam === play.active;
  const other = play.solo ? null : 1 - play.active;
  const iTurn = play.phase === "dial" && onActive && !iRead && me !== null;
  const iCall = play.phase === "call" && other !== null && myTeam === other;

  // The needle follows your own finger at once; the server’s value takes over once you let go.
  const [local, setLocal] = useState<{ value: number; at: number } | null>(null);
  const [holding, setHolding] = useState(false);
  const lastSent = useRef(0);
  const pendingSend = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pendingSend.current), []);
  useEffect(() => {
    if (play.phase !== "dial") setLocal(null);
  }, [play.phase]);
  const useLocal = local !== null && (holding || Date.now() - local.at < 700) && play.phase === "dial";
  const needle = useLocal ? local!.value : play.needle;

  function turn(value: number, done: boolean) {
    setLocal({ value, at: Date.now() });
    setHolding(!done);
    window.clearTimeout(pendingSend.current);
    const wait = sendEvery - (Date.now() - lastSent.current);
    if (done || wait <= 0) {
      lastSent.current = Date.now();
      send({ t: "turn", value });
    } else {
      pendingSend.current = window.setTimeout(() => {
        lastSent.current = Date.now();
        send({ t: "turn", value });
      }, wait);
    }
  }

  const [draft, setDraft] = useState("");
  useEffect(() => setDraft(""), [play.turn]);
  function giveClue(e: FormEvent) {
    e.preventDefault();
    if (draft.trim()) send({ t: "clue", text: draft });
  }

  function end() {
    if (confirmEnd(game.name, play.phase === "over")) room.send({ t: "end" });
  }

  const result = play.result;
  const scale = play.scale;
  const mover = play.movedBy ? who(play.movedBy) : null;

  const title = (() => {
    switch (play.phase) {
      case "teams":
        return "Pick the teams";
      case "clue":
        return iRead ? "Your turn: give a clue" : `${readerName} is thinking of a clue`;
      case "dial":
        return iRead ? "Keep a straight face" : iTurn ? "Turn the dial" : `${teamName(play.active)} is turning the dial`;
      case "call":
        return iCall ? "Left or right?" : `${teamName(other!)} calls left or right`;
      case "reveal":
        return result?.points ? (play.solo ? `+${result.points} points` : `+${result.points} for ${teamName(play.active)}`) : "Missed it";
      default:
        return "Game over";
    }
  })();

  const line = (() => {
    switch (play.phase) {
      case "teams":
        return host ? "Tap Move to swap someone, then start" : "Tap Move to switch team. The host starts";
      case "clue":
        return iRead ? "Only you see the target" : `Reading for ${teamName(play.active)}`;
      case "dial":
        return iRead ? "Your team is turning the dial" : iTurn ? "Drag the needle together, then lock it in" : `${readerName} gave the clue`;
      case "call":
        return iCall ? "Is the target left or right of the needle?" : "Then the target shows";
      case "reveal":
        return play.teams.some((t) => t.score >= play.goal) ? "That’s the game" : result?.catchUp ? `${teamName(play.active)} is behind, so they go again` : `First to ${play.goal} wins`;
      default:
        return "";
    }
  })();

  // Teams win together, so the podium holds teams, not people.
  const ranked = play.teams
    .map((team, t) => ({
      id: `team-${t}`,
      name: play.solo ? "Everyone" : teamLooks[t].name,
      color: play.solo ? "var(--lime)" : teamLooks[t].color,
      connected: true,
      score: team.score,
    }))
    .sort((a, b) => b.score - a.score);

  const listNames = (ids: string[]) => ids.map((id) => who(id).name).join(", ");
  const winner = play.teams.length > 1 ? (play.teams[0].score === play.teams[1].score ? -1 : play.teams[0].score > play.teams[1].score ? 0 : 1) : 0;
  const kicker = play.solo
    ? `${play.teams[0].score} points in ${play.turn} ${play.turn === 1 ? "turn" : "turns"}`
    : winner < 0
      ? `A draw at ${play.teams[0].score} each`
      : `${listNames(play.teams[winner].members)} · ${play.teams[winner].score} to ${play.teams[1 - winner].score}`;

  return (
    <div className="game dial">
      <GameBar game={game} title={title} line={line} onEnd={host ? end : undefined} />

      {play.phase === "teams" ? (
        <TeamPicker play={play} me={me} host={host} who={who} send={send} />
      ) : (
        <div className="dial-body">
          <main className="dial-main">
            <div className="dial-top">
              {(play.phase === "clue" || play.phase === "dial") && play.endsAt ? <Timer seconds={left} size={52} /> : <span className="dial-top-side" />}
              <div className="dial-clue">
                {play.phase === "clue" ? (
                  iRead ? (
                    <form className="dial-clue-form" onSubmit={giveClue}>
                      <label htmlFor="dial-clue-input" className="sr-only">
                        Your clue
                      </label>
                      <input
                        id="dial-clue-input"
                        className="dial-input"
                        value={draft}
                        maxLength={maxClueLength}
                        autoComplete="off"
                        placeholder="e.g. a cup of tea"
                        onChange={(e) => setDraft(e.target.value)}
                      />
                      <button type="submit" className="btn btn-lime" disabled={!draft.trim()}>
                        Give clue
                      </button>
                    </form>
                  ) : (
                    <span className="dial-waiting">
                      <Avatar player={who(reader)} size={34} />
                      {readerName} is thinking…
                    </span>
                  )
                ) : play.clue ? (
                  <span className="dial-clue-text">“{play.clue}”</span>
                ) : (
                  <span className="dial-waiting">No clue</span>
                )}
              </div>
              <span className="dial-top-side dial-turn">Turn {play.turn}</span>
            </div>

            {play.notice && play.phase === "clue" ? <p className="dial-notice">{play.notice}</p> : null}

            <div className="dial-stage">
              <div className="dial-face">
                <DialFace
                  needle={needle}
                  target={play.target}
                  revealed={play.phase === "reveal" || play.phase === "over"}
                  needleColor={mover?.color ?? "var(--text)"}
                  onTurn={iTurn ? turn : undefined}
                  dragging={holding}
                  label={scale ? `Dial from ${scale[0]} to ${scale[1]}, needle at ${Math.round(needle)}` : "Dial"}
                />
                <div className="dial-ends">
                  <span className="dial-end dial-end-left">
                    <span aria-hidden="true">←</span> {scale?.[0]}
                  </span>
                  <span className="dial-end dial-end-right">
                    {scale?.[1]} <span aria-hidden="true">→</span>
                  </span>
                </div>
              </div>

              <div className="dial-actions">
              {play.phase === "clue" && iRead ? (
                <button type="button" className="btn btn-quiet btn-sm" disabled={play.rerollsLeft <= 0} onClick={() => send({ t: "reroll" })}>
                  New scale · {play.rerollsLeft} left
                </button>
              ) : null}

              {play.phase === "dial" ? (
                <>
                  <span className="dial-mover">
                    {mover ? (
                      <>
                        <Avatar player={mover} size={26} />
                        Moved by {play.movedBy === me ? "you" : mover.name}
                      </>
                    ) : (
                      "Nobody has moved it yet"
                    )}
                  </span>
                  {iTurn ? (
                    <button type="button" className="btn btn-lime btn-lg dial-lock" onClick={() => send({ t: "lock" })}>
                      Lock it in
                    </button>
                  ) : null}
                </>
              ) : null}

              {play.phase === "call" ? (
                iCall ? (
                  <div className="dial-calls">
                    <CallButton side="left" onCall={() => send({ t: "call", side: "left" })} />
                    <CallButton side="right" onCall={() => send({ t: "call", side: "right" })} />
                  </div>
                ) : (
                  <span className="dial-mover">{teamName(other!)} is deciding…</span>
                )
              ) : null}

              {play.phase === "reveal" && result ? (
                <>
                  <ul className="dial-result" aria-label="Points this turn">
                    {play.teams.map((_, t) => {
                      const gain = t === play.active ? result.points : result.callRight ? 1 : 0;
                      const note =
                        t === play.active
                          ? result.points === 4
                            ? "Bullseye"
                            : result.points === 3
                              ? "Close"
                              : result.points === 2
                                ? "On the edge"
                                : "Missed"
                          : play.call
                            ? `${nameOf(play.call.by)} called ${play.call.side === "left" ? "←" : "→"} ${result.callRight ? "✓" : "✗"}`
                            : "No call";
                      return (
                        <li key={t} className={`dial-result-row${gain ? "" : " dial-result-none"}`} style={{ borderColor: play.solo ? "var(--lime)" : teamLooks[t].color }}>
                          <span className="dial-result-team">{teamName(t)}</span>
                          <span className="dial-result-note">{note}</span>
                          <span className="dial-result-points">+{gain}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {host ? (
                    <button type="button" className="btn btn-lime" onClick={() => send({ t: "next" })}>
                      Next turn · {left}
                    </button>
                  ) : (
                    <span className="dial-mover">Next turn in {left}</span>
                  )}
                </>
              ) : null}
              </div>
            </div>
          </main>

          <Teams play={play} me={me} who={who} teamName={teamName} />
        </div>
      )}

      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={kicker}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "dial", settings: view.playSettings.dial })}
        />
      ) : null}
    </div>
  );
}

function CallButton({ side, onCall }: { side: Side; onCall: () => void }) {
  return (
    <button type="button" className="btn btn-chalk btn-lg dial-call" onClick={onCall}>
      {side === "left" ? "← Left" : "Right →"}
    </button>
  );
}

interface TeamsProps {
  play: DialView;
  me: string | null;
  who: (id: string | null) => PlayerInfo;
  teamName: (t: number) => string;
}

/** Both teams with their score, everyone in a column: who reads, who moved the dial, what each got this turn. */
function Teams({ play, me, who, teamName }: TeamsProps) {
  return (
    <aside className="dial-teams" aria-label="Teams">
      {play.teams.map((team, t) => {
        const active = t === play.active && play.phase !== "over";
        return (
          <section key={t} className={`dial-team${active ? " dial-team-active" : ""}`} style={{ ["--team" as string]: play.solo ? "var(--lime)" : teamLooks[t].color }}>
            <header className="dial-team-head">
              <span className="dial-team-name">{teamName(t)}</span>
              <span className="dial-team-score">
                {team.score}
                <span>/{play.goal}</span>
              </span>
            </header>
            <ul className="dial-members">
              {team.members.map((id) => {
                const p = who(id);
                const gain = play.phase === "reveal" ? (play.result?.gained[id] ?? 0) : 0;
                const note =
                  id === play.readerId && play.phase !== "over"
                    ? "Reader"
                    : play.phase === "dial" && id === play.movedBy
                      ? "Moved it"
                      : play.phase === "reveal" && play.call?.by === id
                        ? `Called ${play.call.side === "left" ? "←" : "→"}`
                        : !p.connected
                          ? "Away"
                          : id === me
                            ? "You"
                            : null;
                return (
                  <li key={id} className={`dial-member${p.connected ? "" : " player-away"}${id === me ? " dial-member-me" : ""}`}>
                    <Avatar player={p} size={28} />
                    <span className="dial-member-name">
                      <strong>{p.name}</strong>
                      {note ? <span>{note}</span> : null}
                    </span>
                    {play.phase === "reveal" ? <span className={gain ? "dial-gain" : "dial-gain dial-gain-none"}>+{gain}</span> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </aside>
  );
}

interface PickerProps {
  play: DialView;
  me: string | null;
  host: boolean;
  who: (id: string | null) => PlayerInfo;
  send: (move: unknown) => void;
}

/** Before the first turn: two random teams; the host moves anyone, players move themselves. */
function TeamPicker({ play, me, host, who, send }: PickerProps) {
  const short = play.teams.some((t) => t.members.length < 2);
  return (
    <div className="dial-picker">
      <div className="dial-picker-teams">
        {play.teams.map((team, t) => (
          <section key={t} className="dial-pick" style={{ ["--team" as string]: teamLooks[t].color }}>
            <h2 className="dial-pick-name">
              {teamLooks[t].name}
              <span>
                {team.members.length} {team.members.length === 1 ? "player" : "players"}
              </span>
            </h2>
            <ul className="dial-pick-list">
              {team.members.map((id) => {
                const p = who(id);
                return (
                  <li key={id} className="dial-pick-row">
                    <Avatar player={p} size={34} />
                    <span className="dial-pick-who">{id === me ? `${p.name} (you)` : p.name}</span>
                    {host || id === me ? (
                      <button type="button" className="btn btn-quiet btn-sm" aria-label={`Move ${p.name} to ${teamLooks[1 - t].name}`} onClick={() => send({ t: "swap", id })}>
                        Move {t === 0 ? "→" : "←"}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {host ? (
        <div className="dial-picker-actions">
          <button type="button" className="btn btn-quiet" onClick={() => send({ t: "shuffle" })}>
            Shuffle
          </button>
          <button type="button" className="btn btn-lime" disabled={short} onClick={() => send({ t: "go" })}>
            {short ? "Each team needs 2" : "Start"}
          </button>
        </div>
      ) : (
        <p className="dial-picker-wait">The host starts when the teams look right</p>
      )}
    </div>
  );
}
