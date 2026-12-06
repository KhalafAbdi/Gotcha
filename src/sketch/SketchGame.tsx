import type { PlayerInfo, RoomView } from "../../shared/protocol.ts";
import type { SketchView } from "../../shared/sketch.ts";
import { Avatar, Hint, place, Timer } from "../components/bits";
import { GameIcon } from "../components/GameIcon";
import { games } from "../games";
import { useSecondsLeft, type useRoom } from "../net";
import { SketchCanvas } from "./Canvas";
import { Chat } from "./Chat";
import { GameOver } from "../components/GameOver";
import { Inks, Tools, usePen, WordChoices } from "./DrawControls";

interface Props {
  room: ReturnType<typeof useRoom>;
  view: RoomView;
  game: SketchView;
}

const sketch = games.find((g) => g.id === "sketch")!;

function standings(players: PlayerInfo[], game: SketchView) {
  return players
    .filter((p) => game.scores[p.id] !== undefined)
    .map((p) => ({ ...p, score: game.scores[p.id] }))
    .sort((a, b) => b.score - a.score);
}

function names(list: string[]): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** Sketch on any device: computers get the drawing with scores and chat beside it, phones get them stacked. */
export function SketchGame({ room, view, game }: Props) {
  const left = useSecondsLeft(game.endsAt, room.serverNow);
  const pen = usePen();
  const host = view.you.role === "screen";
  const me = view.you.playerId;
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const drawer = byId.get(game.drawerId);
  const drawerName = drawer?.name ?? "Someone";
  const meDrawing = me !== null && me === game.drawerId;
  const iGuessed = me !== null && game.guessed.includes(me);
  const ranked = standings(view.players, game);
  const guessers = ranked.filter((p) => p.id !== game.drawerId);
  const got = game.guessed.map((id) => byId.get(id)?.name ?? "Someone");

  function end() {
    if (game.phase === "over" || window.confirm("End this game of Sketch? The scores go.")) room.send({ t: "end" });
  }

  const title =
    game.phase === "over"
      ? "Game over"
      : game.phase === "reveal"
        ? `${drawerName} drew`
        : meDrawing
          ? game.phase === "choosing"
            ? "Your turn: pick a word"
            : "Your turn to draw"
          : game.phase === "choosing"
            ? `${drawerName} is picking a word`
            : `${drawerName} is drawing`;

  const revealLine = got.length === 0 ? "Nobody got it" : got.length === guessers.length && got.length > 1 ? "Everyone got it" : `${names(got)} got it`;

  return (
    <div className="game">
      <header className="game-bar">
        {host ? (
          <button type="button" className="icon-btn" aria-label="End game and go back to all games" onClick={end}>
            <GameIcon path="M15 6l-6 6 6 6" size={22} />
          </button>
        ) : null}
        <span className="tile-icon stage-icon" style={{ background: sketch.color }}>
          <GameIcon path={sketch.icon} size={24} />
        </span>
        <div className="stage-titles">
          <h1>{title}</h1>
          <span>{meDrawing && game.phase === "drawing" ? "Draw it, don’t write it" : "Type your guess in the chat"}</span>
        </div>
      </header>

      <div className="game-body">
      <ol className="scoreboard" aria-label="Scores">
        {ranked.map((p) => {
          const drawing = p.id === game.drawerId && game.phase !== "over";
          const guessed = game.guessed.includes(p.id) && (game.phase === "drawing" || game.phase === "reveal");
          const note = drawing ? "Drawing" : guessed ? "Got it" : !p.connected ? "Away" : p.id === me ? "You" : null;
          return (
            <li key={p.id} className={`score-row ${drawing ? "score-row-drawer" : ""} ${guessed ? "score-row-won" : ""} ${p.connected ? "" : "player-away"}`}>
              <Avatar player={p} size={30} />
              <span className="score-place">{place(ranked.findIndex((r) => r.score === p.score) + 1)}</span>
              <span className="score-name">
                <strong>{p.name}</strong>
                {note ? <span>{note}</span> : null}
              </span>
              <span className="score-points">
                {p.score}
                {game.phase === "reveal" && game.gained[p.id] ? <span className="score-gain">+{game.gained[p.id]}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
        <div className="game-main">
          <div className="clue-bar">
            {game.phase === "drawing" || game.phase === "choosing" ? <Timer seconds={left} size={52} /> : <span className="clue-side" />}
            <div className="clue">
              {game.phase === "drawing" && game.word ? (
                <span className="known-word">
                  {iGuessed ? "You got it: " : "Draw: "}
                  <strong>{game.word}</strong>
                </span>
              ) : game.phase === "drawing" && game.hint ? (
                <Hint hint={game.hint} />
              ) : game.phase === "drawing" ? (
                <span className="stage-hidden">No hints this game</span>
              ) : null}
            </div>
            <span className="clue-round">
              Round {game.round} of {game.rounds}
            </span>
          </div>

          <div className="paper-frame">
            <div className="paper-box">
              {meDrawing && game.phase === "drawing" ? (
                <SketchCanvas board={room.board} label="Your drawing board" pen={pen.pen} onDraw={(op) => room.send({ t: "draw", op })} />
              ) : (
                <SketchCanvas board={room.board} label={`${drawerName}’s drawing`} />
              )}

              {game.phase === "choosing" ? (
                <div className="paper-cover">
                  {meDrawing ? (
                    <>
                      <span className="cover-title">Pick a word to draw</span>
                      <div className="cover-choices">
                        <WordChoices room={room} game={game} />
                      </div>
                    </>
                  ) : (
                    <>
                      <Avatar player={drawer ?? { name: "?", color: "#A8A3B8" }} size={84} />
                      <span className="cover-title">{drawerName} is picking a word</span>
                    </>
                  )}
                </div>
              ) : null}

              {game.phase === "reveal" ? (
                <div className="paper-cover">
                  <span className="cover-kicker">{drawer?.connected === false && got.length === 0 ? `${drawerName} left` : revealLine}</span>
                  <span className="cover-line">The word was</span>
                  <span className="cover-word">{game.word}</span>
                  <ol className={`turn-tally${ranked.length > 5 ? " turn-tally-two" : ""}`} aria-label="Points this turn">
                    {[...ranked]
                      .sort((a, b) => (game.gained[b.id] ?? 0) - (game.gained[a.id] ?? 0))
                      .map((p, i) => {
                        const gain = game.gained[p.id] ?? 0;
                        return (
                          <li
                            key={p.id}
                            className={`tally-row${gain ? "" : " tally-none"}${p.id === me ? " tally-you" : ""}`}
                            style={{ animationDelay: `${0.25 + i * 0.07}s` }}
                          >
                            <Avatar player={p} size={30} />
                            <span className="tally-name">
                              {p.name}
                              {p.id === game.drawerId ? <span className="tally-note"> drew</span> : null}
                            </span>
                            <span className="tally-points">{gain ? `+${gain}` : "0"}</span>
                          </li>
                        );
                      })}
                  </ol>
                  {host ? (
                    <button type="button" className="btn btn-lime" onClick={() => room.send({ t: "next" })}>
                      Next turn{left > 0 ? ` · ${left}` : ""}
                    </button>
                  ) : (
                    <span className="cover-line">Next turn in {left}</span>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {meDrawing && game.phase === "drawing" ? (
            <div className="draw-tools">
              <Inks pen={pen} />
              <Tools pen={pen} room={room} />
            </div>
          ) : null}
        </div>

        <Chat room={room} view={view} game={game} />
      </div>

      {game.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={`Game over · the last word was ${game.word ?? ""}`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "start", settings: view.settings })}
        />
      ) : null}
    </div>
  );
}
