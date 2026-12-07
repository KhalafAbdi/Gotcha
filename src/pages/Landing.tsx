import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { maxNameLength } from "../../shared/protocol.ts";
import { AvatarMaker, useLook } from "../components/AvatarPicker";
import { LogoMark } from "../components/Logo";
import { cleanCode, codeLength, lastName, markHost, newRoomCode, saveIdentity } from "../room";

export function Landing() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(lastName);
  const me = useLook(name);
  const ready = code.length === codeLength;

  function makeRoom(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const room = newRoomCode();
    markHost(room);
    saveIdentity(room, { playerId: null, name: clean, avatar: me.look.avatar, color: me.look.color });
    navigate(`/room/${room}`);
  }

  function join(event: FormEvent) {
    event.preventDefault();
    if (ready) navigate(`/room/${code}`);
  }

  return (
    <main className="landing">
      <div className="landing-head">
        <span className="logo-tile">
          <LogoMark size={46} />
        </span>
        <h1 className="landing-title">gotcha</h1>
        <p className="landing-sub">Party games for your team. No ads.</p>
      </div>

      {naming ? (
        <form className="landing-actions" onSubmit={makeRoom}>
          <AvatarMaker look={me.look} fromName={me.fromName} onChange={me.change} />
          <label htmlFor="host-name" className="name-label">
            What should we call you?
          </label>
          <input
            id="host-name"
            className="name-input"
            value={name}
            maxLength={maxNameLength}
            autoComplete="nickname"
            autoFocus
            placeholder="e.g. Ali"
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="btn btn-lime btn-lg" disabled={!name.trim()}>
            Make the room
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setNaming(false)}>
            Back
          </button>
        </form>
      ) : (
        <div className="landing-actions">
          <button type="button" className="btn btn-lime btn-lg" onClick={() => setNaming(true)}>
            Make a room
          </button>
          <div className="or">or join one</div>
          <form className="join" onSubmit={join}>
            <label htmlFor="code" className="sr-only">
              Room code
            </label>
            <input
              id="code"
              className="code-input"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="CODE"
              value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))}
            />
            <button type="submit" className={ready ? "btn btn-chalk" : "btn btn-quiet"} disabled={!ready}>
              Join
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
