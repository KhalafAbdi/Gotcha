import { useEffect, useMemo, useState, type FormEvent } from "react";
import { maxNameLength } from "../../shared/protocol.ts";
import { Connecting, Missing, Toast, useToast } from "../components/bits";
import type { Look } from "../../shared/avatar.ts";
import { AvatarMaker, useLook } from "../components/AvatarPicker";
import { LogoMark } from "../components/Logo";
import { useRoom } from "../net";
import { forgetIdentity, lastName, savedIdentity, saveIdentity, type Identity } from "../room";
import { PlayRoute } from "../play/PlayRoute";
import { Lobby } from "../screen/Lobby";
import { SketchGame } from "../sketch/SketchGame";

export function Phone({ code }: { code: string }) {
  const [identity, setIdentity] = useState<Identity | null>(() => savedIdentity(code));
  if (!identity) return <NameForm code={code} onName={(name, look) => setIdentity({ playerId: null, name, avatar: look.avatar, color: look.color })} />;
  return (
    <PhoneRoom
      code={code}
      identity={identity}
      onLeave={() => {
        forgetIdentity(code);
        setIdentity(null);
      }}
    />
  );
}

function NameForm({ code, onName }: { code: string; onName: (name: string, look: Look) => void }) {
  const [name, setName] = useState(lastName);
  const me = useLook(name);
  const clean = name.trim();
  function submit(e: FormEvent) {
    e.preventDefault();
    if (clean) onName(clean, me.look);
  }
  return (
    <main className="phone phone-center">
      <span className="logo-tile phone-logo">
        <LogoMark size={34} />
      </span>
      <form className="name-form" onSubmit={submit}>
        <AvatarMaker look={me.look} fromName={me.fromName} onChange={me.change} />
        <label htmlFor="name" className="name-label">
          What should we call you?
        </label>
        <input id="name" className="name-input" value={name} maxLength={maxNameLength} autoComplete="nickname" placeholder="e.g. Zoe" onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="btn btn-lime btn-lg" disabled={!clean}>
          Join room {code}
        </button>
      </form>
    </main>
  );
}

function PhoneRoom({ code, identity, onLeave }: { code: string; identity: Identity; onLeave: () => void }) {
  const hello = useMemo(() => ({ role: "player" as const, playerId: identity.playerId, name: identity.name, avatar: identity.avatar, color: identity.color }), [identity]);
  const room = useRoom(code, hello, { onJoined: (playerId, name) => saveIdentity(code, { playerId, name }) });
  const [toast, say] = useToast();

  useEffect(() => {
    if (room.notice) say(room.notice.message);
  }, [room.notice, say]);

  if (room.fatal) {
    if (room.fatal.startsWith("Someone here is already called")) {
      return <RetryName message={room.fatal} onRetry={onLeave} />;
    }
    return <Missing title={room.fatal} line="Check the code on the big screen." />;
  }
  if (!room.view) return <Connecting status={room.status} />;

  const me = room.view.players.find((p) => p.id === room.view!.you.playerId);
  if (!me) return <Connecting status={room.status} />;

  return (
    <>
      {room.view.play ? (
        <PlayRoute room={room} view={room.view} play={room.view.play} />
      ) : room.view.game ? (
        <SketchGame room={room} view={room.view} game={room.view.game} />
      ) : (
        <Lobby room={room} view={room.view} say={say} />
      )}
      <Toast message={toast} />
    </>
  );
}

function RetryName({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="phone phone-center">
      <h1 className="phone-title">{message}</h1>
      <button type="button" className="btn btn-lime" onClick={onRetry}>
        Pick another name
      </button>
    </main>
  );
}
