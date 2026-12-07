import { Suspense, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { maxNameLength, maxPlayers, type RoomView } from "../../shared/protocol.ts";
import { AvatarMaker, useLook } from "../components/AvatarPicker";
import { Avatar } from "../components/bits";
import { GameIcon } from "../components/GameIcon";
import { Logo } from "../components/Logo";
import { gameModes, games, type Game, type GameMode } from "../games";
import type { useRoom } from "../net";
import { lastName, roomUrl, saveLook } from "../room";
import { SketchSetup } from "../sketch/SketchSetup";
import { GameInfo } from "./GameInfo";
import { RenameDialog } from "./RenameDialog";
import { playIds, type PlayId } from "../../shared/play/types.ts";
import { playScreens, preloadPlay } from "../play/registry";

type Filter = "All" | GameMode;

interface Props {
  room: ReturnType<typeof useRoom>;
  view: RoomView;
  say: (message: string) => void;
}

/** The hub, on the host’s screen and on every player’s device. Players read about games and pick one; the host starts it. */
export function Lobby({ room, view, say }: Props) {
  const host = view.you.role === "screen";
  const [info, setInfo] = useState<Game | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [filter, setFilter] = useState<Filter>("All");
  const [setup, setSetup] = useState<Game | null>(null);
  const url = roomUrl(view.code);
  const shown = filter === "All" ? games : games.filter((g) => g.mode === filter);
  const players = view.players;
  const empty = Math.max(0, 3 - players.length);
  const [name, setName] = useState(lastName);
  const look = useLook(name);
  const me = view.you.playerId;

  function play(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) room.send({ t: "play", name: name.trim(), avatar: look.look.avatar, color: look.look.color });
  }

  const pickersOf = (id: string) => players.filter((p) => p.connected && view.wishes[p.id] === id);
  const anyPicks = players.some((p) => p.connected && view.wishes[p.id]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      say("Invite link copied");
    } catch {
      say(`Couldn’t copy. The link is ${url}`);
    }
  }

  function pick(game: Game) {
    if (!host) setInfo(game);
    else if (game.id === "sketch" || isPlayId(game.id)) setSetup(game);
    else say(`${game.name} isn’t ready yet`);
  }

  return (
    <div className={host ? "hub" : "hub hub-player"}>
      <header className="hub-bar">
        <Link to="/" aria-label="gotcha home">
          <Logo size={32} />
        </Link>
        <button type="button" className="btn btn-quiet btn-sm" onClick={copyLink}>
          Copy invite link
        </button>
      </header>

      <div className="hub-body">
        <aside className="room" aria-label="Room">
          <div>
            <div className="label">Room code</div>
            <div className="room-code">{view.code}</div>
          </div>

          <div className="room-players">
            <div className="label room-players-head">
              <span>Players</span>
              <span>
                {players.length} of {maxPlayers}
              </span>
            </div>
            <ul className="players">
              {players.map((p) => (
                <li key={p.id} className={p.connected ? "player" : "player player-away"}>
                  {p.id === me ? (
                    <button type="button" className="player-avatar-btn" aria-label="Change your avatar" onClick={() => setRenaming(true)}>
                      <Avatar player={p} />
                    </button>
                  ) : (
                    <Avatar player={p} />
                  )}
                  {p.id === me ? (
                    <button type="button" className="player-name-btn" aria-label={`${p.name}, change your name or avatar`} title="Change your name or avatar" onClick={() => setRenaming(true)}>
                      {p.name}
                    </button>
                  ) : (
                    <span>{p.name}</span>
                  )}
                  {p.id === me ? (
                    <span className="player-note">You</span>
                  ) : p.connected ? null : (
                    <span className="player-note">Away</span>
                  )}
                </li>
              ))}
              {Array.from({ length: empty }, (_, i) => (
                <li key={i} className="player player-empty">
                  <span className="avatar avatar-empty" />
                  <span>Waiting for someone</span>
                </li>
              ))}
            </ul>
          </div>

          {me || !host ? null : (
            <form className="screen-play" onSubmit={play}>
              <AvatarMaker look={look.look} fromName={look.fromName} taken={players.map((p) => p.color)} size={88} onChange={look.change} />
              <label htmlFor="screen-name" className="label">
                Playing too? Your name
              </label>
              <div className="screen-play-row">
                <input id="screen-name" className="screen-play-input" value={name} maxLength={maxNameLength} autoComplete="nickname" placeholder="e.g. Ali" onChange={(e) => setName(e.target.value)} />
                <button type="submit" className="btn btn-lime btn-sm" disabled={!name.trim()}>
                  Play
                </button>
              </div>
            </form>
          )}
        </aside>

        <main className="games">
          <div className="games-head">
            <div className="games-titles">
              <h1 className="games-title">{host ? "What are we playing?" : "What do you want to play?"}</h1>
              <span className="games-sub">
                {host ? (anyPicks ? "Avatars show what people picked. You decide." : "Players can pick what they’d like from their own device") : "Pick one. The host decides and starts it."}
                {host && anyPicks ? (
                  <button type="button" className="games-clear" onClick={() => room.send({ t: "clear-wishes" })}>
                    Clear picks
                  </button>
                ) : null}
              </span>
            </div>
            <div className="filters" role="group" aria-label="Filter games">
              {(["All", ...gameModes] as Filter[]).map((f) => (
                <button key={f} type="button" className="filter" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>

          <ul className="grid">
            {shown.map((game) => (
              <li key={game.id}>
                <button type="button" className={me && view.wishes[me] === game.id ? "tile tile-mine" : "tile"} onClick={() => pick(game)} onPointerEnter={() => isPlayId(game.id) && preloadPlay(game.id)} onFocus={() => isPlayId(game.id) && preloadPlay(game.id)}>
                  <span className="tile-icon" style={{ background: game.color, transform: `rotate(${game.tilt}deg)` }}>
                    <GameIcon path={game.icon} />
                  </span>
                  <span className="tile-name">{game.name}</span>
                  <span className="tile-line">{game.line}</span>
                  <span className="tags">
                    <span className="tag" style={{ color: game.color }}>
                      {game.mode}
                    </span>
                    <span className="tag">{game.players}</span>
                  </span>
                  {pickersOf(game.id).length ? (
                    <span className="tile-picks" aria-label={`Picked by ${pickersOf(game.id).map((p) => p.name).join(", ")}`}>
                      {(pickersOf(game.id).length > 3 ? pickersOf(game.id).slice(0, 2) : pickersOf(game.id)).map((p) => (
                        <Avatar key={p.id} player={p} size={32} />
                      ))}
                      {pickersOf(game.id).length > 3 ? (
                        <span className="avatar tile-picks-more" style={{ width: 32, height: 32 }} aria-hidden="true">
                          +{pickersOf(game.id).length - 2}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </main>
      </div>

      {renaming && me && players.some((p) => p.id === me) ? (
        <RenameDialog
          current={players.find((p) => p.id === me)!}
          others={players.filter((p) => p.id !== me)}
          onClose={() => setRenaming(false)}
          onSave={(newName, newLook) => {
            room.send({ t: "rename", name: newName, avatar: newLook.avatar, color: newLook.color });
            saveLook(newLook);
            setRenaming(false);
          }}
        />
      ) : null}
      {info ? (
        <GameInfo
          game={info}
          pickers={pickersOf(info.id)}
          me={me}
          picked={!!me && view.wishes[me] === info.id}
          onPick={(picked) => {
            room.send({ t: "wish", game: picked ? info.id : null });
            if (picked) say(`You picked ${info.name}`);
            setInfo(null);
          }}
          onClose={() => setInfo(null)}
        />
      ) : null}
      {setup && isPlayId(setup.id) ? <OtherSetup game={setup} view={view} room={room} onClose={() => setSetup(null)} /> : null}
      {setup?.id === "sketch" ? (
        <SketchSetup
          game={setup}
          initial={view.settings}
          players={players.filter((p) => p.connected).length}
          onClose={() => setSetup(null)}
          onStart={(settings) => room.send({ t: "start", settings })}
        />
      ) : null}
    </div>
  );
}

// The hub only needs the ids: rules (and their answers) stay on the server.
const isPlayId = (id: string): id is PlayId => (playIds as string[]).includes(id);

function OtherSetup({ game, view, room, onClose }: { game: Game; view: RoomView; room: Props["room"]; onClose: () => void }) {
  if (!isPlayId(game.id)) return null;
  const id = game.id;
  const { Setup } = playScreens[id];
  return (
    <Suspense fallback={null}>
    <Setup
      game={game}
      initial={view.playSettings[id]}
      players={view.players.filter((p) => p.connected).length}
      onClose={onClose}
      onStart={(settings) => room.send({ t: "begin", game: id, settings })}
    />
    </Suspense>
  );
}
