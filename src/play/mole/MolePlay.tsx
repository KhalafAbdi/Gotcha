import { useEffect, useState, type ReactNode } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import type { MoleView } from "../../../shared/play/mole.ts";
import { Avatar, place, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { useSecondsLeft } from "../../net";
import type { PlayProps } from "../types";
import "./mole.css";

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

function PlayerPick({ players, me, chosen, disabled, onPick }: { players: PlayerInfo[]; me: string | null; chosen?: string | null; disabled?: (p: PlayerInfo) => string | null; onPick: (id: string) => void }) {
  return (
    <ul className="mole-picks">
      {players.map((p) => {
        const why = disabled?.(p) ?? null;
        return (
          <li key={p.id}>
            <button type="button" className={`mole-pick${chosen === p.id ? " mole-pick-on" : ""}`} disabled={!!why} onClick={() => onPick(p.id)}>
              <Avatar player={p} size={34} />
              <span className="mole-pick-name">
                {p.name}
                {p.id === me ? " (you)" : ""}
                {why ? <small>{why}</small> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function MolePlay({ game, room, view, play: v, me, host, send }: PlayProps<MoleView>) {
  const left = useSecondsLeft(v.endsAt, room.serverNow);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const who = (id: string | null | undefined): PlayerInfo => (id && byId.get(id)) || { id: id ?? "", name: "Someone", color: "#A8A3B8", connected: false };
  const name = (id: string | null | undefined) => (id === me ? "You" : who(id).name);
  const inGame = me !== null && v.seats.includes(me);
  const isMole = v.card?.mole === true;
  const seated = v.seats.map(who);
  const here = seated.filter((p) => p.connected);

  const [cardOpen, setCardOpen] = useState(false);
  const [crossed, setCrossed] = useState<{ round: number; set: number[] }>({ round: v.round, set: [] });
  const [mode, setMode] = useState<"none" | "accuse" | "guess">("none");
  const [guess, setGuess] = useState<number | null>(null);
  const crossedNow = crossed.round === v.round ? crossed.set : [];

  useEffect(() => {
    setMode("none");
    setGuess(null);
  }, [v.phase, v.round]);
  useEffect(() => setCardOpen(false), [v.round]);

  const ranked = seated.map((p) => ({ ...p, score: v.scores[p.id] ?? 0 })).sort((a, b) => b.score - a.score);
  const placeOf = (score: number) => ranked.findIndex((r) => r.score === score) + 1;
  const res = v.result;
  const guessing = isMole && (v.phase === "lastGuess" || (v.phase === "asking" && mode === "guess"));
  const lastRound = v.round >= v.rounds;

  function end() {
    if (confirmEnd(game.name, v.phase === "over")) room.send({ t: "end" });
  }

  // What the bar says
  let title = "";
  let line = "";
  if (v.phase === "asking") {
    title = v.askerId === me ? "Your turn to ask" : `${who(v.askerId).name} is asking`;
    line = v.askerId === me ? "Ask anyone a question out loud, then tap who" : "Whoever answers asks next";
  } else if (v.phase === "accuse" && v.accusation) {
    title = `${name(v.accusation.accuserId)} ${v.accusation.accuserId === me ? "accuse" : "accuses"} ${v.accusation.suspectId === me ? "you" : who(v.accusation.suspectId).name}`;
    line = "Clock stopped. Everyone has to agree";
  } else if (v.phase === "final") {
    title = "Time’s up";
    line = "Vote for who you think the mole is";
  } else if (v.phase === "lastGuess" && v.guessing) {
    title = v.guessing.moleId === me ? "You’re caught" : `${who(v.guessing.moleId).name} was the mole`;
    line = "One guess at the place";
  } else if (v.phase === "result") {
    title = `Round ${v.round} of ${v.rounds}`;
    line = res ? `The place was ${res.place}` : "";
  } else {
    title = "Game over";
  }

  // The round’s outcome, in words
  let headline = "";
  let subline = "";
  let good = true;
  if (res) {
    const mole = who(res.moleId).name;
    const suspect = who(res.suspectId).name;
    switch (res.outcome) {
      case "caught":
        headline = `Caught. ${mole} was the mole`;
        subline = res.guess ? `${mole} guessed ${res.guess}` : `${mole} didn’t guess in time`;
        break;
      case "caughtGuessed":
        headline = `${mole} was caught, but named the place`;
        subline = "The mole still scores";
        good = false;
        break;
      case "framed":
        headline = `${suspect} wasn’t the mole`;
        subline = `${mole} was. The mole scores big`;
        good = false;
        break;
      case "escaped":
        headline = "The mole got away";
        subline = res.suspectId ? `${suspect} got the most votes, but ${mole} was the mole` : `No clear vote. ${mole} was the mole`;
        good = false;
        break;
      case "guessed":
        headline = `${mole} was the mole and named the place`;
        subline = "The mole stopped the round and guessed right";
        good = false;
        break;
      case "missed":
        headline = `${mole} was the mole, and guessed wrong`;
        subline = `${mole} guessed ${res.guess ?? "nothing"}`;
        break;
      case "moleLeft":
        headline = "The mole left";
        subline = `${mole} was the mole. Nobody scores`;
        break;
    }
  }

  const toggleCross = (i: number) =>
    setCrossed({ round: v.round, set: crossedNow.includes(i) ? crossedNow.filter((n) => n !== i) : [...crossedNow, i] });

  // The middle of the page, by phase
  let panel: ReactNode = null;
  if (v.phase === "asking" && mode === "accuse" && inGame) {
    panel = (
      <section className="mole-panel" aria-label="Accuse someone">
        <h2 className="mole-panel-title">Who’s the mole?</h2>
        <p className="mole-panel-line">The clock stops and everyone votes. You get one accusation a round</p>
        <PlayerPick
          players={here.filter((p) => p.id !== me)}
          me={me}
          onPick={(id) => {
            send({ type: "accuse", suspectId: id });
            setMode("none");
          }}
        />
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setMode("none")}>
          Back
        </button>
      </section>
    );
  } else if (v.phase === "asking") {
    const asker = who(v.askerId);
    const myTurn = v.askerId === me;
    panel = (
      <section className="mole-panel" aria-live="polite">
        <div className="mole-asker">
          <Avatar player={asker} size={myTurn ? 56 : 72} />
          <div className="mole-asker-text">
            <span className="mole-panel-kicker">{v.askedById ? `${name(v.askedById)} asked ${myTurn ? "you" : asker.name}` : "First question"}</span>
            <strong>{myTurn ? "You ask next" : `${asker.name} asks next`}</strong>
          </div>
        </div>
        {myTurn ? (
          <>
            <p className="mole-panel-line">Who did you ask?</p>
            <PlayerPick
              players={here.filter((p) => p.id !== me)}
              me={me}
              disabled={(p) => (p.id === v.askedById && here.length > 2 ? "Asked you: can’t ask back" : null)}
              onPick={(id) => send({ type: "asked", targetId: id })}
            />
          </>
        ) : (
          <p className="mole-panel-line">Answer out loud without giving the place away</p>
        )}
        {v.lastAccusation ? (
          <p className="mole-note">
            {name(v.lastAccusation.accuserId)} accused {who(v.lastAccusation.suspectId).name}: {v.lastAccusation.yes} of {v.lastAccusation.of} agreed, so play on
          </p>
        ) : null}
      </section>
    );
  } else if (v.phase === "accuse" && v.accusation) {
    const a = v.accusation;
    const suspect = who(a.suspectId);
    const canVote = me !== null && a.voters.includes(me) && a.mine === null;
    panel = (
      <section className="mole-panel mole-panel-center" aria-live="polite">
        <div className="mole-versus">
          <Avatar player={who(a.accuserId)} size={56} />
          <span className="mole-versus-arrow" aria-hidden="true">→</span>
          <Avatar player={suspect} size={80} />
        </div>
        <h2 className="mole-panel-title">{a.suspectId === me ? "Everyone’s voting on you" : `Is ${suspect.name} the mole?`}</h2>
        <p className="mole-panel-line">
          {a.voted.filter((id) => a.voters.includes(id)).length} of {a.voters.length} voted · one no and play goes on
        </p>
        {canVote ? (
          <div className="mole-vote">
            <button type="button" className="btn btn-lime btn-lg" onClick={() => send({ type: "vote", yes: true })}>
              Yes, it’s {suspect.name}
            </button>
            <button type="button" className="btn btn-quiet btn-lg" onClick={() => send({ type: "vote", yes: false })}>
              No
            </button>
          </div>
        ) : a.mine !== null && me !== null ? (
          <p className="mole-panel-kicker">You said {a.mine ? "yes" : "no"}</p>
        ) : null}
      </section>
    );
  } else if (v.phase === "final" && v.final) {
    const f = v.final;
    panel = (
      <section className="mole-panel" aria-live="polite">
        <h2 className="mole-panel-title">Who’s the mole?</h2>
        <p className="mole-panel-line">
          {f.voted.filter((id) => f.voters.includes(id)).length} of {f.voters.length} voted · the most votes is out, a tie lets the mole go
        </p>
        {inGame ? <PlayerPick players={seated.filter((p) => p.id !== me)} me={me} chosen={f.mine} onPick={(id) => send({ type: "finalVote", suspectId: id })} /> : null}
      </section>
    );
  } else if (v.phase === "lastGuess" && v.guessing) {
    const mine = v.guessing.moleId === me;
    panel = (
      <section className="mole-panel mole-panel-center" aria-live="polite">
        <Avatar player={who(v.guessing.moleId)} size={80} />
        <h2 className="mole-panel-title">{mine ? "Name the place to still score" : `${who(v.guessing.moleId).name} is guessing the place`}</h2>
        <p className="mole-panel-line">{mine ? "Tap it in the list below" : "If they name it, the mole scores"}</p>
      </section>
    );
  } else if (v.phase === "result" && res) {
    const rows = [...seated].sort((a, b) => (res.gained[b.id] ?? 0) - (res.gained[a.id] ?? 0));
    panel = (
      <section className="mole-panel mole-result" aria-live="polite">
        <span className={`mole-result-kicker ${good ? "mole-good" : "mole-bad"}`}>{subline}</span>
        <h2 className="mole-result-title">{headline}</h2>
        <ol className={`mole-tally${rows.length > 5 ? " mole-tally-two" : ""}`} aria-label="Points this round">
          {rows.map((p, i) => {
            const gain = res.gained[p.id] ?? 0;
            const voted = res.finalVotes?.[p.id];
            return (
              <li key={p.id} className={`mole-tally-row${gain ? "" : " mole-tally-none"}${p.id === me ? " mole-tally-you" : ""}`} style={{ animationDelay: `${0.2 + i * 0.06}s` }}>
                <Avatar player={p} size={30} />
                <span className="mole-tally-name">
                  {p.name}
                  <small className={p.id === res.moleId ? "mole-tally-mole" : ""}>
                    {p.id === res.moleId ? "The mole" : (res.roles[p.id] ?? "")}
                    {voted ? ` · voted ${who(voted).name}` : ""}
                  </small>
                </span>
                <span className="mole-tally-points">{gain ? `+${gain}` : "0"}</span>
              </li>
            );
          })}
        </ol>
        {host ? (
          <button type="button" className="btn btn-lime" onClick={() => send({ type: "next" })}>
            {lastRound ? "Final scores" : "Next round"} · {left}
          </button>
        ) : (
          <span className="mole-panel-line">{lastRound ? "Final scores" : "Next round"} in {left}</span>
        )}
      </section>
    );
  }

  // The round clock (or the vote’s)
  const clockBlock =
    v.phase === "asking" ? (
      <span className={`mole-clock${left <= 60 ? " mole-clock-low" : ""}`} role="timer" aria-label={`${left} seconds left in the round`}>
        {clock(left)}
      </span>
    ) : v.phase === "accuse" ? (
      <span className="mole-clock mole-clock-stopped" aria-label="Round clock stopped">
        {clock(v.pausedLeft ?? 0)}
      </span>
    ) : v.phase === "final" ? (
      <span className="mole-clock mole-clock-low">0:00</span>
    ) : v.phase === "lastGuess" ? null : (
      <span className="mole-clock mole-clock-place">{res?.place ?? ""}</span>
    );

  const placeList = (
    <section className={`mole-places${guessing ? " mole-places-guess" : ""}`} aria-label="Every place">
      <div className="mole-places-head">
        <span className="mole-panel-kicker">
          {guessing ? "Tap the place you think it is" : v.phase === "result" ? "The place" : "Every place · tap to cross off"}
        </span>
        {guessing && v.phase === "asking" ? (
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setMode("none")}>
            Back
          </button>
        ) : null}
      </div>
      {guessing && guess !== null ? (
        <div className="mole-confirm" role="alertdialog" aria-label="Confirm your guess">
          <span>
            Guess <strong>{v.places[guess]}</strong>?
          </span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setGuess(null)}>
            No
          </button>
          <button
            type="button"
            className="btn btn-lime btn-sm"
            onClick={() => {
              send({ type: "guess", place: guess });
              setGuess(null);
            }}
          >
            Guess it
          </button>
        </div>
      ) : null}
      <ul className="mole-place-grid">
        {v.places.map((p, i) => {
          const off = crossedNow.includes(i);
          const answer = v.phase === "result" && res?.place === p;
          const wrongGuess = v.phase === "result" && res?.guess === p && !answer;
          return (
            <li key={p}>
              <button
                type="button"
                className={`mole-place${off && !guessing ? " mole-place-off" : ""}${answer ? " mole-place-answer" : ""}${wrongGuess ? " mole-place-wrong" : ""}${guess === i ? " mole-place-picked" : ""}`}
                disabled={v.phase === "result" || v.phase === "over"}
                aria-pressed={guessing ? guess === i : off}
                onClick={() => (guessing ? setGuess(i) : toggleCross(i))}
              >
                {p}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const card = v.card;
  const showSide = inGame && v.phase !== "result" && v.phase !== "over";

  return (
    <div className="game mole-game">
      <GameBar game={game} title={title} line={line} onEnd={host ? end : undefined} />

      <div className={`mole-body${showSide ? "" : " mole-body-noside"}`}>
        <ol className="scoreboard mole-scores" aria-label="Scores">
          {ranked.map((p) => {
            let note: string | null = null;
            if (v.phase === "asking" && p.id === v.askerId) note = "Asking";
            else if (v.phase === "accuse" && v.accusation) note = p.id === v.accusation.suspectId ? "Accused" : v.accusation.voted.includes(p.id) ? "Voted" : null;
            else if (v.phase === "final" && v.final) note = v.final.voted.includes(p.id) ? "Voted" : null;
            else if (v.phase === "result" && res?.moleId === p.id) note = "The mole";
            if (!note) note = !p.connected ? "Away" : p.id === me ? "You" : null;
            const gain = v.phase === "result" ? (res?.gained[p.id] ?? 0) : 0;
            return (
              <li key={p.id} className={`score-row${note === "Asking" || note === "Accused" ? " score-row-drawer" : ""}${p.connected ? "" : " player-away"}`}>
                <Avatar player={p} size={30} />
                <span className="score-place">{place(placeOf(p.score))}</span>
                <span className="score-name">
                  <strong>{p.name}</strong>
                  {note ? <span>{note}</span> : null}
                </span>
                <span className="score-points">
                  {p.score}
                  {gain ? <span className="score-gain">+{gain}</span> : null}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="mole-main">
          <div className="mole-clock-row">
            {clockBlock}
            <span className="mole-round">
              Round {v.round} of {v.rounds}
              {v.phase === "asking" ? ` · ${v.questions} ${v.questions === 1 ? "question" : "questions"}` : ""}
            </span>
            {v.phase === "accuse" || v.phase === "final" || v.phase === "lastGuess" ? <Timer seconds={left} size={52} /> : null}
          </div>
          {panel}
          {placeList}
        </div>

        {showSide ? (
          <aside className="mole-side">
            {card ? (
              <button
                type="button"
                className={`mole-card${cardOpen ? (card.mole ? " mole-card-mole" : " mole-card-open") : ""}`}
                aria-expanded={cardOpen}
                onClick={() => setCardOpen((o) => !o)}
              >
                {!cardOpen ? (
                  <>
                    <span className="mole-card-hint">Your card</span>
                    <span className="mole-card-title mole-card-dots">••••••</span>
                    <span className="mole-card-sub">Tap to see it · keep it hidden</span>
                  </>
                ) : card.mole ? (
                  <>
                    <span className="mole-card-hint">Tap to hide</span>
                    <span className="mole-card-title">You’re the mole</span>
                    <span className="mole-card-sub">Blend in. Work out where you are, or stop and guess</span>
                  </>
                ) : (
                  <>
                    <span className="mole-card-hint">The place · tap to hide</span>
                    <span className="mole-card-title">{card.place}</span>
                    <span className="mole-card-sub">Your role: {card.role}</span>
                  </>
                )}
              </button>
            ) : null}
            {isMole && cardOpen && v.phase === "asking" ? (
              <button type="button" className="btn mole-btn-pink" onClick={() => setMode(mode === "guess" ? "none" : "guess")}>
                {mode === "guess" ? "Back to asking" : "Stop and guess the place"}
              </button>
            ) : null}

            {v.phase === "asking" ? (
              <div className="mole-actions">
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={v.accusers.includes(me!)}
                  onClick={() => setMode(mode === "accuse" ? "none" : "accuse")}
                >
                  {v.accusers.includes(me!) ? "Accusation used" : "Accuse someone"}
                </button>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {v.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={`Game over · ${v.rounds} ${v.rounds === 1 ? "round" : "rounds"}`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "mole", settings: view.playSettings.mole })}
        />
      ) : null}
    </div>
  );
}
