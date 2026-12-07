import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { BannedOutcome, BannedView } from "../../../shared/play/banned.ts";
import { bannedChoices, cleanBannedSettings, defaultBannedSettings, type BannedSettings } from "../../../shared/play/banned-settings.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./banned.css";

const icons = {
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  rounds: "M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4",
  skips: "M5 5l7 7-7 7M13 5l7 7-7 7",
};

function BannedSetup({ game, initial, players, onClose, onStart }: SetupProps<BannedSettings>) {
  const [s, setS] = useState<BannedSettings>(() => cleanBannedSettings(initial ?? defaultBannedSettings));
  const set = <K extends keyof BannedSettings>(key: K, value: BannedSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  return (
    <SetupSheet
      game={game}
      blurb="Two teams. Describe the word without saying the banned ones, while the other team listens for slips."
      players={players}
      minPlayers={4}
      maxPlayers={10}
      problem={players > 0 && players < 4 ? "Needs at least 4 players" : null}
      onReset={() => setS(defaultBannedSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="banned-time" icon={icons.time} label="Turn time" hint="How long each talker has">
        <NumberSelect id="banned-time" value={s.turnTime} options={bannedChoices.turnTime} format={(n) => `${n} seconds`} onChange={(n) => set("turnTime", n)} />
      </SettingRow>
      <SettingRow id="banned-rounds" icon={icons.rounds} label="Rounds" hint="How many times everyone talks">
        <NumberSelect id="banned-rounds" value={s.rounds} options={bannedChoices.rounds} format={(n) => (n === 1 ? "Once each" : `${n}× each`)} onChange={(n) => set("rounds", n)} />
      </SettingRow>
      <SettingRow id="banned-skips" icon={icons.skips} label="Skips" hint="Each turn, and they cost nothing">
        <NumberSelect id="banned-skips" value={s.skips} options={bannedChoices.skips} format={(n) => (n ? `${n} a turn` : "No limit")} onChange={(n) => set("skips", n)} />
      </SettingRow>
    </SetupSheet>
  );
}

const teamLooks = [
  { name: "Orange", color: "var(--orange)" },
  { name: "Violet", color: "var(--violet)" },
];

const unknown: PlayerInfo = { id: "", name: "Someone", color: "#A8A3B8", connected: false };

const outcomeText: Record<BannedOutcome, string> = { got: "Got it", skip: "Skipped", buzz: "Buzzed" };

function BannedPlay({ game, room, view, play, me, host, send }: PlayProps<BannedView>) {
  const left = useSecondsLeft(play.endsAt ?? undefined, room.serverNow);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const who = (id: string | null) => (id ? (byId.get(id) ?? unknown) : unknown);
  const nameOf = (id: string | null) => (id === me ? "You" : who(id).name);
  const talker = play.talkerId;
  const iTalk = me !== null && me === talker;
  const active = teamLooks[play.active];
  const other = teamLooks[1 - play.active];
  const myTeam = play.myTeam;
  const iBuzz = play.phase === "talk" && myTeam !== null && myTeam !== play.active && play.card !== null;
  const got = play.done.filter((d) => d.outcome === "got").length;
  const buzzed = play.done.filter((d) => d.outcome === "buzz").length;
  const net = got - buzzed;

  // Keys for laptops: the talker uses Space or Enter for Got it and S to skip; the other team buzzes with B or Space.
  const keyAction = (key: string): unknown => {
    const space = key === " " || key === "Enter";
    const k = key.toLowerCase();
    if (play.phase === "ready" && iTalk && space) return { t: "begin" };
    if (play.phase === "talk" && play.card) {
      if (iTalk && space) return { t: "got", key: play.card.key };
      if (iTalk && k === "s" && play.skipsLeft !== 0) return { t: "skip", key: play.card.key };
      if (iBuzz && (k === "b" || key === " ")) return { t: "buzz", key: play.card.key };
    }
    if (play.phase === "after" && host && space) return { t: "next" };
    return null;
  };
  const keyRef = useRef(keyAction);
  keyRef.current = keyAction;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      // A button you tabbed to does its own thing on Space and Enter.
      if (t instanceof HTMLButtonElement && (e.key === " " || e.key === "Enter")) return;
      const move = keyRef.current(e.key);
      if (!move) return;
      e.preventDefault();
      send(move);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [send]);

  /** A mouse click leaves no focus behind, so Space goes back to meaning Got it or Buzz. */
  function clicked(e: MouseEvent<HTMLButtonElement>, move: unknown) {
    if (e.detail > 0) e.currentTarget.blur();
    send(move);
  }

  function end() {
    if (confirmEnd(game.name, play.phase === "over")) room.send({ t: "end" });
  }

  const title = (() => {
    switch (play.phase) {
      case "teams":
        return "Pick the teams";
      case "ready":
        return iTalk ? "You’re talking next" : `${nameOf(talker)} talks for ${active.name}`;
      case "talk":
        return iTalk ? "Describe it" : iBuzz ? "Listen for banned words" : myTeam === play.active ? "Guess out loud" : `${nameOf(talker)} is describing`;
      case "after":
        return `${net > 0 ? "+" : ""}${points(net)} for ${active.name}`;
      default:
        return "Game over";
    }
  })();

  const line = (() => {
    switch (play.phase) {
      case "teams":
        return host ? "Tap Move to swap someone, then start" : "Tap Move to switch team. The host starts";
      case "ready":
        return iTalk ? "Start when your team is listening" : myTeam === play.active ? "Get ready to guess out loud" : myTeam === null ? `${active.name} guesses, ${other.name} listens` : "You’ll see the card. Buzz if they slip";
      case "talk":
        return iTalk ? "Don’t say the word or the banned ones" : iBuzz ? `Buzz if ${who(talker).name} says one` : `Turn ${play.turn} of ${play.turns}`;
      case "after":
        return play.turn >= play.turns ? "That was the last turn" : `Turn ${play.turn} of ${play.turns}`;
      default:
        return "";
    }
  })();

  // Teams win together, so the podium holds teams.
  const ranked = play.teams
    .map((team, t) => ({ id: `team-${t}`, name: teamLooks[t].name, color: teamLooks[t].color, connected: true, score: team.score }))
    .sort((a, b) => b.score - a.score);
  const best = Object.entries(play.talked)
    .map(([id, s]) => ({ id, net: s.got - s.buzzed, got: s.got }))
    .sort((a, b) => b.net - a.net || b.got - a.got)[0];
  const [a, b] = play.teams.map((t) => t.score);
  const kicker = [best && best.got > 0 ? `Best talker: ${nameOf(best.id)}, ${best.got} ${best.got === 1 ? "card" : "cards"}` : null, a === b ? `A draw at ${a} each` : `${Math.max(a, b)} to ${Math.min(a, b)}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="game banned">
      <GameBar game={game} title={title} line={line} onEnd={host ? end : undefined} />

      {play.phase === "teams" ? (
        <TeamPicker play={play} me={me} host={host} who={who} send={send} />
      ) : (
        <div className="banned-body">
          <main className="banned-main">
            <div className="banned-top">
              {play.phase === "talk" ? <Timer seconds={left} size={56} /> : null}
              <Scores play={play} />
            </div>

            {play.notice ? <p className="banned-notice">{play.notice}</p> : null}

            {play.phase === "ready" ? (
              <div className="banned-center">
                <Avatar player={who(talker)} size={88} />
                <span className="banned-big">{iTalk ? "You’re up" : `${who(talker).name} is up`}</span>
                <span className="banned-hint">
                  {play.turnTime} seconds{play.skipsLeft === null ? ", skip as often as you like" : `, ${play.skipsLeft} ${play.skipsLeft === 1 ? "skip" : "skips"}`}
                </span>
                {iTalk ? (
                  <button type="button" className="btn btn-lime btn-lg banned-wide" onClick={(e) => clicked(e, { t: "begin" })}>
                    Start <Kbd k="Space" />
                  </button>
                ) : host ? (
                  <button type="button" className="btn btn-quiet" onClick={() => send({ t: "begin" })}>
                    Start for {who(talker).name}
                  </button>
                ) : (
                  <span className="banned-hint">{who(talker).name} starts the clock</span>
                )}
              </div>
            ) : null}

            {play.phase === "talk" ? (
              play.card ? (
                <div className="banned-stage">
                  <div className="banned-card" key={play.card.key}>
                    <span className="banned-word">{play.card.word}</span>
                    <ul className="banned-list" aria-label="Banned words">
                      {play.card.banned.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                  <Tally play={play} nameOf={nameOf} />
                  {iTalk ? (
                    <div className="banned-actions">
                      <button
                        type="button"
                        className="btn btn-chalk btn-lg banned-skip"
                        disabled={play.skipsLeft === 0}
                        onClick={(e) => clicked(e, { t: "skip", key: play.card!.key })}
                      >
                        Skip{play.skipsLeft === null ? "" : ` · ${play.skipsLeft}`} <Kbd k="S" />
                      </button>
                      <button type="button" className="btn btn-lime btn-lg banned-got" onClick={(e) => clicked(e, { t: "got", key: play.card!.key })}>
                        Got it <Kbd k="Space" />
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="btn btn-lg banned-buzz" onClick={(e) => clicked(e, { t: "buzz", key: play.card!.key })}>
                      Buzz <Kbd k="B" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="banned-center">
                  <Avatar player={who(talker)} size={88} />
                  <span className="banned-big">{myTeam === play.active ? "Guess out loud" : `${active.name} is guessing`}</span>
                  <span className="banned-got-count">
                    {points(net)}
                    <span>{net === 1 || net === -1 ? "point" : "points"} this turn</span>
                  </span>
                  <Tally play={play} nameOf={nameOf} />
                </div>
              )
            ) : null}

            {play.phase === "after" ? (
              <div className="banned-after">
                {play.done.length ? (
                  <ul className="banned-done" aria-label="Cards this turn">
                    {play.done.map((d, i) => (
                      <li key={i} className={`banned-done-row banned-is-${d.outcome}`}>
                        <span className="banned-done-word">{d.word}</span>
                        <span className="banned-done-note">{d.outcome === "buzz" && d.by ? `Buzzed by ${nameOf(d.by)}` : outcomeText[d.outcome]}</span>
                        <span className="banned-done-points">{d.outcome === "got" ? "+1" : d.outcome === "buzz" ? "−1" : "0"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="banned-hint banned-center-text">No cards this turn</span>
                )}
                {host ? (
                  <button type="button" className="btn btn-lime banned-next" onClick={(e) => clicked(e, { t: "next" })}>
                    {play.turn >= play.turns ? "See who won" : "Next turn"} · {left} <Kbd k="Space" />
                  </button>
                ) : (
                  <span className="banned-hint banned-center-text">Next turn in {left}</span>
                )}
              </div>
            ) : null}
          </main>

          <Teams play={play} me={me} who={who} />
        </div>
      )}

      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={kicker}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "banned", settings: view.playSettings.banned })}
        />
      ) : null}
    </div>
  );
}

/** A small key hint on a button, for laptops. */
function Kbd({ k }: { k: string }) {
  return (
    <kbd className="banned-kbd" aria-hidden="true">
      {k}
    </kbd>
  );
}

/** Scores can go below zero: show a real minus. */
const points = (n: number) => (n < 0 ? `−${-n}` : String(n));

/** Both team scores side by side. */
function Scores({ play }: { play: BannedView }) {
  return (
    <div className="banned-scores">
      {play.teams.map((t, i) => (
        <span key={i} className={`banned-score${i === play.active && play.phase !== "over" ? " banned-score-on" : ""}`} style={{ ["--team" as string]: teamLooks[i].color }}>
          <span className="banned-score-name">{teamLooks[i].name}</span>
          <strong>{points(t.score)}</strong>
        </span>
      ))}
    </div>
  );
}

/** How this turn is going, and the last card’s fate. */
function Tally({ play, nameOf }: { play: BannedView; nameOf: (id: string | null) => string }) {
  const count = (o: BannedOutcome) => play.done.filter((d) => d.outcome === o).length;
  const last = play.done[play.done.length - 1];
  return (
    <div className="banned-tally">
      <span className="banned-tally-got">Got {count("got")}</span>
      <span>Skipped {count("skip")}</span>
      <span className="banned-tally-buzz">Buzzed {count("buzz")}</span>
      {last ? (
        <span className={`banned-last banned-is-${last.outcome}`} key={play.done.length}>
          {last.outcome === "buzz" ? `${nameOf(last.by)} buzzed` : outcomeText[last.outcome]}
        </span>
      ) : null}
    </div>
  );
}

/** Both teams down the side: who talks, who has talked. Hidden on phones, where the scores sit on top. */
function Teams({ play, me, who }: { play: BannedView; me: string | null; who: (id: string | null) => PlayerInfo }) {
  return (
    <aside className="banned-teams" aria-label="Teams">
      {play.teams.map((team, t) => (
        <section key={t} className={`banned-team${t === play.active ? " banned-team-on" : ""}`} style={{ ["--team" as string]: teamLooks[t].color }}>
          <header className="banned-team-head">
            <span className="banned-team-name">{teamLooks[t].name}</span>
            <span className="banned-team-score">{points(team.score)}</span>
          </header>
          <ul className="banned-members">
            {team.members.map((id) => {
              const p = who(id);
              const stats = play.talked[id];
              const note = id === play.talkerId && (play.phase === "ready" || play.phase === "talk") ? "Talking" : !p.connected ? "Away" : stats ? `${stats.got} got${stats.buzzed ? `, ${stats.buzzed} buzzed` : ""}` : id === me ? "You" : null;
              return (
                <li key={id} className={`banned-member${p.connected ? "" : " player-away"}${id === me ? " banned-member-me" : ""}`}>
                  <Avatar player={p} size={28} />
                  <span className="banned-member-name">
                    <strong>{p.name}</strong>
                    {note ? <span>{note}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </aside>
  );
}

interface PickerProps {
  play: BannedView;
  me: string | null;
  host: boolean;
  who: (id: string | null) => PlayerInfo;
  send: (move: unknown) => void;
}

/** Before the first turn: two random teams; the host moves anyone, players move themselves. */
function TeamPicker({ play, me, host, who, send }: PickerProps) {
  const short = play.teams.some((t) => t.members.length < 2);
  return (
    <div className="banned-picker">
      <div className="banned-picker-teams">
        {play.teams.map((team, t) => (
          <section key={t} className="banned-pick" style={{ ["--team" as string]: teamLooks[t].color }}>
            <h2 className="banned-pick-name">
              {teamLooks[t].name}
              <span>
                {team.members.length} {team.members.length === 1 ? "player" : "players"}
              </span>
            </h2>
            <ul className="banned-pick-list">
              {team.members.map((id) => {
                const p = who(id);
                return (
                  <li key={id} className="banned-pick-row">
                    <Avatar player={p} size={34} />
                    <span className="banned-pick-who">{id === me ? `${p.name} (you)` : p.name}</span>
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
        <div className="banned-picker-actions">
          <button type="button" className="btn btn-quiet" onClick={() => send({ t: "shuffle" })}>
            Shuffle
          </button>
          <button type="button" className="btn btn-lime" disabled={short} onClick={() => send({ t: "go" })}>
            {short ? "Each team needs 2" : "Start"}
          </button>
        </div>
      ) : (
        <p className="banned-hint">The host starts when the teams look right</p>
      )}
    </div>
  );
}

export const screens: PlayScreens = {
  Setup: BannedSetup,
  Play: BannedPlay,
};
