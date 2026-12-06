import { useState } from "react";
import { defaultNightfallSettings, nightfallChoices, raidersFor, sideOf, type NightfallSettings, type NightfallView, type NightRole } from "../../../shared/play/nightfall.ts";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { Avatar, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameIcon } from "../../components/GameIcon";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import { actAsk, dayFor, nightFor, quietFor, roleA, roleColor, roleLines, roleNames, savedFor, takenFor } from "./narration";
import "./nightfall.css";

const icons = {
  moon: "M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  clock: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z",
  mask: "M4 7c3-2 13-2 16 0 0 7-3 12-8 12S4 14 4 7zM8.5 11h2M13.5 11h2",
  vote: "M9 12l2 2 4-4M4 4h16v16H4z",
};

const minutes = (s: number) => (s % 60 ? `${Math.floor(s / 60)}½ minutes` : s === 60 ? "1 minute" : `${s / 60} minutes`);

function names(list: string[]): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

type Lookup = (id: string | null | undefined) => PlayerInfo;
type NameOf = (id: string | null | undefined) => string;

function Setup({ game, initial, players, onClose, onStart }: SetupProps<NightfallSettings>) {
  const [s, setS] = useState<NightfallSettings>({ ...defaultNightfallSettings, ...initial });
  const set = <K extends keyof NightfallSettings>(key: K, value: NightfallSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const count = Math.min(10, Math.max(5, players));
  const onOff = (key: "lookout" | "healer" | "revealRoles", on: string, off: string) => (
    <select id={key} className="select" value={s[key] ? "on" : "off"} onChange={(e) => set(key, e.target.value === "on")}>
      <option value="on">{on}</option>
      <option value="off">{off}</option>
    </select>
  );
  return (
    <SetupSheet
      game={game}
      blurb="Secret roles. The screen narrates the night, you argue by day."
      players={players}
      minPlayers={5}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultNightfallSettings)}
      onStart={() => onStart(s)}
      onClose={onClose}
    >
      <SettingRow id="discussion" icon={icons.clock} label="Discussion time" hint="Talk before each vote">
        <NumberSelect id="discussion" value={s.discussion} options={nightfallChoices.discussion} format={minutes} onChange={(n) => set("discussion", n)} />
      </SettingRow>
      <SettingRow id="raiders" icon={icons.mask} label="Raiders" hint="1 for 5–6 players, 2 for 7–9, 3 for 10">
        <span className="nf-setting-value">
          {raidersFor(count)} with {count} players
        </span>
      </SettingRow>
      <SettingRow id="lookout" icon={icons.eye} label="Lookout" hint="Learns one player’s side each night">
        {onOff("lookout", "In the game", "Left out")}
      </SettingRow>
      <SettingRow id="healer" icon={icons.shield} label="Healer" hint="Guards one player each night">
        {onOff("healer", "In the game", "Left out")}
      </SettingRow>
      <SettingRow id="revealRoles" icon={icons.vote} label="Roles when someone’s out" hint="Taken or banished">
        {onOff("revealRoles", "Shown to everyone", "Kept secret")}
      </SettingRow>
    </SetupSheet>
  );
}

const fate = (out: { how: "taken" | "banished"; round: number } | undefined) => (!out ? "Made it" : out.how === "taken" ? `Taken, night ${out.round}` : `Banished, day ${out.round}`);

function Play({ game, room, view, play: v, me, host, send }: PlayProps<NightfallView>) {
  const left = useSecondsLeft(v.endsAt, room.serverNow);
  const [peek, setPeek] = useState(false);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const who: Lookup = (id) => byId.get(id ?? "") ?? { id: id ?? "?", name: "Someone", color: "#6f6a82", connected: false };
  const nameOf: NameOf = (id) => (id === me ? "You" : who(id).name);
  const roleOf = (id: string | null | undefined) => v.players.find((p) => p.id === id)?.role;
  const dark = v.phase === "night" || v.phase === "roles";
  const alive = v.players.filter((p) => p.alive);
  const raiderIds = v.players.filter((p) => p.role === "raider").map((p) => p.id);

  function end() {
    if (confirmEnd(game.name, v.phase === "over")) room.send({ t: "end" });
  }

  const phaseLabel = {
    roles: "Your role",
    night: `Night ${v.round}`,
    dawn: `Morning ${v.round}`,
    day: `Day ${v.round}`,
    vote: `The vote · day ${v.round}`,
    verdict: `Day ${v.round}`,
    over: "Game over",
  }[v.phase];

  // The narrator: one big line for the room, one under it.
  let head = "";
  let sub = "";
  let reveal: { id: string; role?: NightRole } | null = null;
  if (v.phase === "roles") {
    head = "Saltmarsh, after dark";
    sub = `${v.counts.raider} ${v.counts.raider === 1 ? "raider has" : "raiders have"} slipped in among you. Check your role, keep a straight face.`;
  } else if (v.phase === "night") {
    head = nightFor(v.round).head;
    sub = nightFor(v.round).line;
  } else if (v.phase === "dawn" || v.phase === "day") {
    const d = v.dawn;
    head = d?.taken ? takenFor(v.round, who(d.taken).name) : d?.saved ? savedFor(v.round) : quietFor(v.round);
    if (d?.taken) reveal = { id: d.taken, role: roleOf(d.taken) };
    sub = v.phase === "day" ? dayFor(v.round) : d?.taken ? "" : "Everyone woke up.";
  } else if (v.phase === "vote") {
    head = "Point your finger";
    sub = "Vote to banish someone, or skip. Most votes goes; a tie sends nobody.";
  } else if (v.phase === "verdict") {
    const b = v.verdict?.banished;
    const all = Object.values(v.verdict?.votes ?? {});
    head = b ? `${nameOf(b)} ${b === me ? "are" : "is"} banished` : all.length && all.every((t) => t === "skip") ? "The village held back" : "No agreement: nobody goes";
    if (b) reveal = { id: b, role: roleOf(b) };
    sub = b ? "" : "Night falls again soon.";
  }

  const line =
    v.phase === "night"
      ? v.spectator
        ? "You’re out: you see every pick"
        : "Everyone taps something"
      : v.phase === "day"
        ? "Talk it out loud"
        : v.phase === "vote"
          ? `${v.vote?.voted ?? 0} of ${v.vote?.voters ?? 0} voted`
          : v.spectator && v.phase !== "over"
            ? "You’re out: you see everything"
            : v.phase === "roles"
              ? "Read it, then tap Got it"
              : "";

  const nextLabel = v.phase === "roles" ? "Start the night" : v.phase === "dawn" ? "To the day" : v.phase === "day" ? "Start the vote" : v.phase === "verdict" ? "Next night" : null;

  return (
    <div className={`game nf${dark ? " nf-dark" : ""}`}>
      <GameBar game={game} title={phaseLabel} line={line} onEnd={host ? end : undefined} />

      <div className="nf-body">
        <main className={`nf-main${me && v.you ? "" : " nf-main-solo"}`}>
          <section className="nf-narrator" aria-live="polite">
            <span className={`nf-sky ${dark ? "nf-sky-moon" : "nf-sky-sun"}`}>
              <GameIcon path={dark ? icons.moon : icons.sun} size={40} />
            </span>
            <h2 className="nf-head" key={head}>
              {head}
            </h2>
            {reveal ? (
              <span className="nf-reveal">
                {reveal.role ? (
                  <>
                    {nameOf(reveal.id)} {reveal.id === me ? "were" : "was"} <strong style={{ color: roleColor[reveal.role] }}>{roleA[reveal.role]}</strong>
                  </>
                ) : (
                  `${nameOf(reveal.id)}’s role stays secret`
                )}
              </span>
            ) : null}
            {sub ? <p className="nf-sub">{sub}</p> : null}
            {v.phase !== "over" && (v.endsAt !== undefined || (host && nextLabel)) ? (
              <div className="nf-controls">
                {v.endsAt !== undefined ? <Timer seconds={left} size={56} /> : null}
                {host && nextLabel ? (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ type: "next" })}>
                    {nextLabel}
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {me && v.you ? (
            <section className="nf-panel">
              {v.you.alive && v.phase !== "over" ? <RoleCard v={v} me={me} peek={peek} setPeek={setPeek} nameOf={nameOf} /> : null}
              <Action v={v} me={me} peek={peek} send={send} who={who} nameOf={nameOf} />
            </section>
          ) : null}
        </main>

        <aside className="nf-village" aria-label="The village">
          <div className="nf-village-head">
            <span>The village</span>
            <span>
              {alive.length} of {v.players.length} left
            </span>
          </div>
          <ol className="nf-people">
            {v.players.map((p) => {
              const info = who(p.id);
              const notes = [
                p.id === me ? "You" : null,
                p.alive ? null : fate(p.out),
                p.done && p.alive && (v.phase === "roles" || v.phase === "day") ? "Ready" : null,
                p.done && p.alive && v.phase === "vote" ? "Voted" : null,
                info.connected ? null : "Away",
              ].filter(Boolean);
              // What only you know stays behind the role card’s peek, so nobody reads it over your shoulder.
              const open = v.spectator || peek || (!p.alive && v.settings.revealRoles);
              const check = v.checks.filter((c) => c.target === p.id).at(-1);
              return (
                <li key={p.id} className={`nf-person${p.alive ? "" : " nf-out"}${p.id === me ? " nf-me" : ""}`}>
                  <Avatar player={info} size={32} />
                  <span className="nf-person-name">
                    <strong>{info.name}</strong>
                    {notes.length ? <span>{notes.join(" · ")}</span> : null}
                  </span>
                  {p.role && open ? (
                    <span className="nf-tag" style={{ color: roleColor[p.role] }}>
                      {roleNames[p.role]}
                    </span>
                  ) : check && peek ? (
                    <span className="nf-tag" style={{ color: check.side === "raiders" ? "var(--pink)" : "var(--lime)" }}>
                      {check.side === "raiders" ? "Raider" : "Village"}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {v.spectator && v.history.length && v.phase !== "over" ? <NightLog v={v} nameOf={(id) => who(id).name} /> : null}
        </aside>
      </div>

      {v.phase === "over" ? (
        <div className="over" role="dialog" aria-modal="true" aria-labelledby="nf-over-title">
          <div className="over-inner">
            <span className="over-kicker">
              Game over · {raiderIds.length === 1 ? "the raider was" : "the raiders were"} {names(raiderIds.map((id) => nameOf(id)))}
            </span>
            <h1 id="nf-over-title" className={`over-title${v.winner === "raiders" ? " nf-over-raiders" : ""}`}>
              {v.winner === "village" ? "The village wins" : "The raiders win"}
            </h1>
            {me && v.you ? <span className="nf-over-you">{`You were ${roleA[v.you.role]}: ${sideOf(v.you.role) === v.winner ? "you win" : "you lose"}`}</span> : null}
            <ol className="over-rest nf-over-list" aria-label="Everyone’s role">
              {[...v.players]
                .sort((a, b) => Number(sideOf(b.role!) === v.winner) - Number(sideOf(a.role!) === v.winner))
                .map((p, i) => (
                  <li key={p.id} className={`over-row${p.id === me ? " over-you" : ""}${sideOf(p.role!) === v.winner ? "" : " nf-lost"}`} style={{ animationDelay: `${0.4 + i * 0.05}s` }}>
                    <Avatar player={who(p.id)} size={32} />
                    <span className="over-name">{p.id === me ? `${who(p.id).name} (you)` : who(p.id).name}</span>
                    <span className="nf-over-fate">{fate(p.out)}</span>
                    <span className="nf-tag" style={{ color: roleColor[p.role!] }}>
                      {roleNames[p.role!]}
                    </span>
                  </li>
                ))}
            </ol>
            {v.history.length ? <NightLog v={v} nameOf={(id) => who(id).name} /> : null}
            {host ? (
              <div className="over-actions">
                <button type="button" className="btn btn-quiet" onClick={() => room.send({ t: "end" })}>
                  Back to games
                </button>
                <button type="button" className="btn btn-lime" onClick={() => room.send({ t: "begin", game: "nightfall", settings: view.playSettings.nightfall ?? v.settings })}>
                  Play again
                </button>
              </div>
            ) : (
              <span className="over-wait">The host picks what’s next</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RoleCard({ v, me, peek, setPeek, nameOf }: { v: NightfallView; me: string; peek: boolean; setPeek: (b: boolean) => void; nameOf: NameOf }) {
  const role = v.you!.role;
  const shown = peek || v.phase === "roles";
  const crew = v.team.filter((id) => id !== me);
  return (
    <button
      type="button"
      className={`nf-role${shown ? " nf-role-shown" : ""}`}
      style={shown ? { borderColor: roleColor[role] } : undefined}
      onClick={() => setPeek(!peek)}
      aria-pressed={shown}
      disabled={v.phase === "roles"}
    >
      <span className="nf-role-hint">{v.phase === "roles" ? "Your role · keep it to yourself" : shown ? "Tap to hide" : "Tap to see your role"}</span>
      <span className="nf-role-name" style={shown ? { color: roleColor[role] } : undefined}>
        {shown ? roleNames[role] : "• • • •"}
      </span>
      <span className="nf-role-line">
        {shown ? (role === "raider" && crew.length ? `Your crew: ${names(crew.map(nameOf))}. ${roleLines.raider}` : roleLines[role]) : "Keep your screen low"}
      </span>
    </button>
  );
}

function Action({ v, me, peek, send, who, nameOf }: { v: NightfallView; me: string; peek: boolean; send: (m: unknown) => void; who: Lookup; nameOf: NameOf }) {
  const you = v.you!;
  const self = v.players.find((p) => p.id === me);
  if (v.phase === "roles") {
    const count = v.players.filter((p) => p.done).length;
    return (
      <div className="nf-act">
        <button type="button" className={`btn btn-lg ${self?.done ? "btn-quiet" : "btn-lime"} nf-wide`} onClick={() => send({ type: "ready" })}>
          {self?.done ? "Ready · tap to undo" : "Got it"}
        </button>
        <span className="nf-small">
          {count} of {v.players.length} ready
        </span>
      </div>
    );
  }

  if (!you.alive) return <Watching v={v} who={who} nameOf={nameOf} />;

  if (v.phase === "night" && v.night) {
    const n = v.night;
    if (n.act === "sleep") {
      return (
        <div className="nf-act">
          <span className="nf-ask">{n.mine ? "Sleeping" : actAsk.sleep}</span>
          <button type="button" className={`btn btn-lg ${n.mine ? "btn-quiet" : "btn-lime"} nf-wide`} disabled={!!n.mine} onClick={() => send({ type: "act" })}>
            {n.mine ? "Sweet dreams" : "Sleep"}
          </button>
          <span className="nf-small">{n.settling ? "The night is ending" : `${n.waiting} still awake`}</span>
        </div>
      );
    }
    const crewPicks = Object.entries(n.picks).filter(([by]) => by !== me);
    const list = n.blocked && !n.options.includes(n.blocked) && v.players.find((p) => p.id === n.blocked)?.alive ? [...n.options, n.blocked] : n.options;
    return (
      <div className="nf-act">
        <span className="nf-ask">{actAsk[n.act ?? "sleep"]}</span>
        <div className="nf-picks">
          {list.map((id) => {
            const mine = n.mine === id;
            const blocked = id === n.blocked;
            const from = crewPicks.filter(([, t]) => t === id).map(([by]) => who(by).name);
            return (
              <button key={id} type="button" className={`nf-pick${mine ? " nf-pick-on" : ""}`} disabled={blocked} onClick={() => send({ type: "act", target: id })}>
                <Avatar player={who(id)} size={32} />
                <span className="nf-pick-name">{nameOf(id)}</span>
                <span className="nf-pick-note">{blocked ? "Guarded last night" : mine ? (from.length ? `You and ${names(from)}` : "Your pick") : from.length ? `${names(from)}’s pick` : ""}</span>
              </button>
            );
          })}
        </div>
        <span className="nf-small">
          {n.mine
            ? n.settling
              ? "The night is ending: you can still change"
              : "Done: you can change until everyone is"
            : you.role === "raider" && v.team.length > 1
              ? "Your crew sees your pick. Most picks wins"
              : "Only you see this"}
        </span>
      </div>
    );
  }

  if (v.phase === "dawn" || v.phase === "day") {
    const last = v.checks.at(-1);
    const count = v.players.filter((p) => p.alive && p.done).length;
    return (
      <div className="nf-act">
        {peek && you.role === "lookout" && last && last.round === v.round ? (
          <span className="nf-finding">
            Last night you watched {who(last.target).name}:{" "}
            <strong style={{ color: last.side === "raiders" ? "var(--pink)" : "var(--lime)" }}>{last.side === "raiders" ? "a raider" : "on the village’s side"}</strong>
          </span>
        ) : null}
        {v.phase === "day" ? (
          <>
            <button type="button" className={`btn btn-lg ${self?.done ? "btn-quiet" : "btn-lime"} nf-wide`} onClick={() => send({ type: "ready" })}>
              {self?.done ? "Ready · tap to undo" : "Ready to vote"}
            </button>
            <span className="nf-small">
              {count} of {v.players.filter((p) => p.alive).length} ready to vote
            </span>
          </>
        ) : (
          <span className="nf-small">Look up: the day starts in a moment</span>
        )}
      </div>
    );
  }

  if (v.phase === "vote" && v.vote) {
    const mine = v.vote.mine;
    return (
      <div className="nf-act">
        <span className="nf-ask">Who do you banish?</span>
        <div className="nf-picks">
          {v.players
            .filter((p) => p.alive && p.id !== me)
            .map((p) => (
              <button key={p.id} type="button" className={`nf-pick${mine === p.id ? " nf-pick-on" : ""}`} onClick={() => send({ type: "vote", target: p.id })}>
                <Avatar player={who(p.id)} size={32} />
                <span className="nf-pick-name">{who(p.id).name}</span>
                <span className="nf-pick-note">{mine === p.id ? "Your vote" : ""}</span>
              </button>
            ))}
          <button type="button" className={`nf-pick nf-skip${mine === "skip" ? " nf-pick-on" : ""}`} onClick={() => send({ type: "vote", target: "skip" })}>
            <span className="nf-pick-name">Skip</span>
            <span className="nf-pick-note">{mine === "skip" ? "Your vote" : "Nobody goes"}</span>
          </button>
        </div>
        <span className="nf-small">{mine ? "You can change until everyone has voted" : "Votes show once everyone has voted"}</span>
      </div>
    );
  }

  if (v.phase === "verdict" && v.verdict) return <Votes votes={v.verdict.votes} who={who} nameOf={nameOf} />;
  return null;
}

/** Everyone’s votes, grouped by who they went to. */
function Votes({ votes, who, nameOf, title = "The votes" }: { votes: Record<string, string>; who: Lookup; nameOf: NameOf; title?: string }) {
  const tally = new Map<string, string[]>();
  for (const [by, t] of Object.entries(votes)) tally.set(t, [...(tally.get(t) ?? []), by]);
  const rows = [...tally.entries()].sort((a, b) => b[1].length - a[1].length);
  return (
    <div className="nf-act">
      <span className="nf-ask">{title}</span>
      {rows.length ? (
        <ol className="nf-votes">
          {rows.map(([target, by]) => (
            <li key={target} className="nf-vote-row">
              {target === "skip" ? <span className="nf-vote-skip">–</span> : <Avatar player={who(target)} size={30} />}
              <span className="nf-vote-name">
                <strong>{target === "skip" ? "Skip" : nameOf(target)}</strong>
                <span>{by.map((id) => nameOf(id)).join(", ")}</span>
              </span>
              <span className="nf-vote-count">{by.length}</span>
            </li>
          ))}
        </ol>
      ) : (
        <span className="nf-small">Nobody voted</span>
      )}
    </div>
  );
}

/** A spectator’s panel: everything, live. */
function Watching({ v, who, nameOf }: { v: NightfallView; who: Lookup; nameOf: NameOf }) {
  if (v.phase === "night" && v.night) {
    const n = v.night;
    const raid = Object.entries(n.picks);
    const living = (role: NightRole) => v.players.some((p) => p.role === role && p.alive);
    return (
      <div className="nf-act">
        <span className="nf-ask">Tonight, from the dark</span>
        <ul className="nf-log">
          <li>Raiders: {raid.length ? raid.map(([by, t]) => `${nameOf(by)} → ${nameOf(t)}`).join(", ") : "still choosing"}</li>
          {living("lookout") ? <li>Lookout: {n.lookoutPick ? `watching ${nameOf(n.lookoutPick)}` : "still choosing"}</li> : null}
          {living("healer") ? <li>Healer: {n.healerPick ? `guarding ${nameOf(n.healerPick)}` : "still choosing"}</li> : null}
          <li>{n.waiting} still awake</li>
        </ul>
      </div>
    );
  }
  if (v.phase === "vote" && v.vote?.votes) return <Votes votes={v.vote.votes} who={who} nameOf={nameOf} title="Votes so far" />;
  if (v.phase === "verdict" && v.verdict) return <Votes votes={v.verdict.votes} who={who} nameOf={nameOf} />;
  return (
    <div className="nf-act">
      <span className="nf-ask">You’re out</span>
      <span className="nf-small">Watch all you like, but no hints: the living have to work it out</span>
    </div>
  );
}

function NightLog({ v, nameOf }: { v: NightfallView; nameOf: NameOf }) {
  return (
    <div className="nf-history">
      <span className="nf-village-head">
        <span>Every night</span>
      </span>
      <ul className="nf-log">
        {v.history.map((h) => (
          <li key={h.round}>
            <strong>Night {h.round}:</strong> {h.taken ? `${nameOf(h.taken)} taken` : h.saved ? "the healer saved the target" : "nobody taken"}
            {h.lookout ? ` · lookout watched ${nameOf(h.lookout)}` : ""}
            {h.healer ? ` · healer guarded ${nameOf(h.healer)}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const screens: PlayScreens = { Setup, Play };
