import { useState, type FormEvent } from "react";
import type { FakerResult, FakerView } from "../../../shared/play/faker.ts";
import { cleanFakerSettings, defaultFakerSettings, fakerChoices, fakerMaxGuess, fakerPoints, type FakerSettings } from "../../../shared/play/faker-settings.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import { FakerBoard } from "./FakerBoard";
import "./faker.css";

const icons = {
  rounds: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  lines: "M4 18c3-8 6-8 8-4s5 4 8-4",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
};

function FakerSetup({ game, initial, players, onClose, onStart }: SetupProps<FakerSettings>) {
  const [s, setS] = useState<FakerSettings>(() => cleanFakerSettings(initial ?? defaultFakerSettings));
  const lines = Math.max(players, 4) * s.perPlayer;
  return (
    <SetupSheet
      game={game}
      blurb="Everyone adds one line to a shared drawing of the secret word. One of you doesn’t know the word. Find them."
      players={players}
      minPlayers={4}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultFakerSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="faker-rounds" icon={icons.rounds} label="Rounds" hint="A new word and faker each round">
        <NumberSelect id="faker-rounds" value={s.rounds} options={fakerChoices.rounds} format={(n) => (n === 1 ? "1 round" : `${n} rounds`)} onChange={(rounds) => setS({ ...s, rounds })} />
      </SettingRow>
      <SettingRow id="faker-lines" icon={icons.lines} label="Lines each" hint={`${lines} lines a drawing`}>
        <NumberSelect id="faker-lines" value={s.perPlayer} options={fakerChoices.perPlayer} format={(n) => (n === 1 ? "1 line" : `${n} lines`)} onChange={(perPlayer) => setS({ ...s, perPlayer })} />
      </SettingRow>
      <SettingRow id="faker-time" icon={icons.time} label="Time a line">
        <NumberSelect id="faker-time" value={s.lineTime} options={fakerChoices.lineTime} format={(n) => `${n} s`} onChange={(lineTime) => setS({ ...s, lineTime })} />
      </SettingRow>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };

function headline(r: FakerResult, name: (id: string) => string, me: string | null): { title: string; line: string } {
  const faker = r.faker === me ? "You" : name(r.faker);
  const was = r.faker === me ? "were" : "was";
  switch (r.outcome) {
    case "caught":
      return { title: `Caught: ${faker} ${was} the faker`, line: r.guess ? `Guessed “${r.guess}”. Not it.` : "No guess at the word." };
    case "guessed":
      return { title: `${faker} ${was} the faker, and guessed it`, line: `Caught, but “${r.guess}” was close enough.` };
    case "escaped":
      return {
        title: `${faker} got away`,
        line: r.accused ? `Most votes went to ${r.accused === me ? "you" : name(r.accused)}.` : "The vote didn’t land on anyone.",
      };
    case "fakerLeft":
      return { title: `${faker} ${was} the faker, and left`, line: "Nobody scores this round." };
  }
}

function GuessForm({ category, send }: { category: string; send: (move: unknown) => void }) {
  const [guess, setGuess] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    if (guess.trim()) send({ t: "guess", text: guess });
  }
  return (
    <form className="faker-guess" onSubmit={submit}>
      <label htmlFor="faker-guess" className="faker-guess-label">
        You’re caught. Name the word to score {fakerPoints.guess}.
      </label>
      <div className="faker-guess-row">
        <input
          id="faker-guess"
          className="faker-field"
          value={guess}
          maxLength={fakerMaxGuess}
          autoFocus
          autoComplete="off"
          autoCapitalize="off"
          placeholder="Your guess"
          aria-label={`Your guess, from ${category}`}
          onChange={(e) => setGuess(e.target.value)}
        />
        <button type="submit" className="btn btn-lime" disabled={!guess.trim()}>
          Guess
        </button>
      </div>
    </form>
  );
}

function FakerGame({ game, room, view, play, me, host, send }: PlayProps<FakerView>) {
  const left = useSecondsLeft(play.endsAt || undefined, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const name = (id: string) => info(id).name;
  const colorOf = (id: string) => info(id).color;
  const seated = me !== null && play.players.some((p) => p.id === me);
  const card = play.card;
  const r = play.result;
  const myTurn = play.phase === "draw" && play.drawer === me;

  const title =
    play.phase === "look"
      ? card
        ? "Look at your card"
        : "Everyone’s looking at their card"
      : play.phase === "draw"
        ? myTurn
          ? "Your line"
          : `${name(play.drawer ?? "")} is drawing`
        : play.phase === "vote"
          ? "Who’s the faker?"
          : play.phase === "guess"
            ? "One guess at the word"
            : play.phase === "result"
              ? "The reveal"
              : "Game over";
  const line =
    play.phase === "draw"
      ? `Round ${play.round} of ${play.rounds} · line ${play.turn + 1} of ${play.turns}`
      : `Round ${play.round} of ${play.rounds} · ${play.perPlayer === 1 ? "1 line" : `${play.perPlayer} lines`} each`;

  const next = play.order.length ? play.order[(play.turn + 1) % play.order.length] : null;
  const rows = play.players.map((p) => ({
    id: p.id,
    score: p.score,
    left: p.left,
    note:
      play.phase === "draw"
        ? p.id === play.drawer
          ? "drawing"
          : p.id === next && play.turn + 1 < play.turns
            ? "next"
            : undefined
        : play.phase === "vote"
          ? play.voted.includes(p.id)
            ? "voted"
            : "voting"
          : r && r.gained[p.id]
            ? `+${r.gained[p.id]}`
            : undefined,
    hot: play.phase === "result" && !!r && r.gained[p.id] > 0,
  }));
  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);

  const cardChip = card ? (
    card.faker ? (
      <span className="faker-chip faker-chip-fake">You’re the faker</span>
    ) : (
      <span className="faker-chip faker-chip-word">{card.word}</span>
    )
  ) : null;

  const board = (
    <div className="faker-pad">
      <div className={`faker-paper${myTurn ? " faker-paper-turn" : ""}`}>
        <FakerBoard
          lines={play.lines}
          live={play.live}
          colorOf={colorOf}
          label="The drawing"
          pen={myTurn && me ? { me, turn: play.turn } : null}
          timeUp={myTurn && left === 0}
          onInk={(turn, points) => send({ t: "ink", turn, points })}
          onLift={(turn) => send({ t: "lift", turn })}
        />
      </div>
    </div>
  );

  let stage;
  if (play.phase === "look") {
    stage = (
      <div className="faker-look">
        <Timer seconds={left} size={58} />
        <span className="faker-kicker">The category is</span>
        <span className="faker-category-big">{play.category}</span>
        {card ? (
          card.faker ? (
            <>
              <span className="faker-big faker-big-fake">You’re the faker</span>
              <span className="faker-hint">You don’t know the word. Watch the others’ lines and blend in.</span>
            </>
          ) : (
            <>
              <span className="faker-kicker">The word is</span>
              <span className="faker-big">{card.word}</span>
              <span className="faker-hint">One of you doesn’t know it. Draw so the others can tell you know, but the faker can’t guess it.</span>
            </>
          )
        ) : (
          <span className="faker-hint">Everyone has the word on their phone, except the faker.</span>
        )}
        {host ? (
          <button type="button" className="btn btn-lime faker-host" onClick={() => send({ t: "next" })}>
            Start drawing
          </button>
        ) : null}
      </div>
    );
  } else if (play.phase === "over") {
    stage = board;
  } else {
    const othersHere = play.players.filter((p) => p.id !== me);
    const picks = new Map<string, string[]>();
    for (const [by, pick] of Object.entries(r?.votes ?? {})) picks.set(pick, [...(picks.get(pick) ?? []), by]);
    const h = r ? headline(r, name, me) : null;
    const mine = r && me ? r.gained[me] : 0;

    stage = (
      <>
        <div className="faker-top">
          <div className="faker-what">
            <span className="faker-category">{play.category}</span>
            {play.phase === "result" && r ? <span className="faker-chip faker-chip-word">{r.word}</span> : cardChip}
          </div>
          {play.phase === "draw" ? (
            <div className={`faker-turn${myTurn ? " faker-turn-mine" : ""}`}>
              {play.drawer ? <Avatar player={info(play.drawer)} size={30} /> : null}
              <span>{myTurn ? "One line. Don’t lift your finger." : `${name(play.drawer ?? "")}’s line`}</span>
            </div>
          ) : null}
          {play.phase !== "result" ? <Timer seconds={left} size={52} /> : null}
        </div>

        {play.phase === "result" && h ? (
          <div className="faker-reveal">
            <span className="faker-reveal-title">{h.title}</span>
            <span className="faker-hint">
              {h.line} The word was <strong className="faker-word-inline">{r!.word}</strong>.
              {seated && mine ? ` You scored ${mine}.` : ""}
            </span>
          </div>
        ) : null}

        {play.phase === "guess" ? (
          play.caught === me ? (
            <GuessForm key={play.round} category={play.category} send={send} />
          ) : (
            <div className="faker-reveal">
              <span className="faker-reveal-title">Caught: {play.caught ? name(play.caught) : "the faker"}</span>
              <span className="faker-hint">They get one guess at the word. Right, and they still score.</span>
            </div>
          )
        ) : null}

        {board}

        {play.phase === "vote" ? (
          seated ? (
            <div className="faker-vote">
              <span className="faker-hint faker-center">
                {play.myVote ? `You picked ${name(play.myVote)}. ${play.voted.length} of ${play.players.filter((p) => !p.left).length} have voted.` : "Who didn’t know the word? Tap them."}
              </span>
              <div className="faker-grid" role="group" aria-label="Vote for the faker">
                {othersHere.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`faker-pick${play.myVote === p.id ? " faker-pick-mine" : ""}`}
                    disabled={!!play.myVote || p.left}
                    onClick={() => send({ t: "vote", pick: p.id })}
                  >
                    <Avatar player={info(p.id)} size={36} />
                    <span className="faker-pick-name">{name(p.id)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <span className="faker-hint faker-center">
              Vote on your phones. {play.voted.length} of {play.players.filter((p) => !p.left).length} have voted.
            </span>
          )
        ) : null}

        {play.phase === "result" && r ? (
          <div className="faker-grid faker-grid-result" aria-label="Votes">
            {play.players.map((p) => {
              const by = picks.get(p.id) ?? [];
              return (
                <div key={p.id} className={`faker-pick${p.id === r.faker ? " faker-pick-faker" : " faker-pick-dim"}`}>
                  <Avatar player={info(p.id)} size={36} />
                  <span className="faker-pick-name">{p.id === me ? "You" : name(p.id)}</span>
                  {by.length ? (
                    <span className="faker-pickers" aria-label={`${by.length} votes`}>
                      {by.slice(0, 4).map((id) => (
                        <Avatar key={id} player={info(id)} size={20} />
                      ))}
                      {by.length > 4 ? <span className="faker-more">+{by.length - 4}</span> : null}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {play.phase === "result" && host ? (
          <button type="button" className="btn btn-lime faker-host" onClick={() => send({ t: "next" })}>
            {play.round < play.rounds ? "Next round" : "See scores"}
          </button>
        ) : null}
      </>
    );
  }

  return (
    <div className={`game faker faker-${play.phase}`}>
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage faker-stage" aria-label="Faker">
          {stage}
        </section>
        <aside className="race-side faker-side">
          <span className="race-side-head">Scores</span>
          <RaceScores rows={rows} info={info} me={me} />
        </aside>
      </div>
      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={play.round < play.rounds ? `Ended in round ${play.round} of ${play.rounds}` : `${play.rounds === 1 ? "1 round" : `${play.rounds} rounds`} of drawing and lying`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "faker", settings: view.playSettings.faker ?? defaultFakerSettings })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: FakerSetup, Play: FakerGame };
