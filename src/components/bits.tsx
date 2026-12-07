import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { lookFromName } from "../../shared/avatar.ts";
import type { PlayerInfo } from "../../shared/protocol.ts";
import { AvatarArt } from "./AvatarArt";

/** A player’s creature. Stand-ins for someone who left have no avatar: one is drawn from their name. */
export function Avatar({ player, size = 38, style }: { player: Pick<PlayerInfo, "name" | "color" | "avatar">; size?: number; style?: CSSProperties }) {
  return (
    <span className="avatar" style={{ width: size, height: size, ...style }} aria-hidden="true">
      <AvatarArt avatar={player.avatar ?? lookFromName(player.name).avatar} color={player.color} className="avatar-art" />
    </span>
  );
}

export function Timer({ seconds, size = 76 }: { seconds: number; size?: number }) {
  return (
    <span className={seconds <= 10 ? "timer timer-low" : "timer"} style={{ width: size, height: size, fontSize: size * 0.4 }} role="timer" aria-label={`${seconds} seconds left`}>
      {seconds}
    </span>
  );
}

/** "_" letters as blanks; spaces between words kept wide. */
export function Hint({ hint, className }: { hint: string; className?: string }) {
  const words = hint.split(" ");
  return (
    <span className={`hint ${className ?? ""}`} aria-label={`${hint.replace(/_/g, "").length} of ${hint.replace(/ /g, "").length} letters shown`}>
      {words.map((word, w) => (
        <span key={w} className="hint-word">
          {[...word].map((ch, i) => (
            <span key={i} className={ch === "_" ? "hint-blank" : "hint-letter"}>
              {ch === "_" ? "" : ch}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export function useToast(): [string, (message: string) => void] {
  const [toast, setToast] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const say = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(""), 2600);
  }, []);
  return [toast, say];
}

export function Toast({ message }: { message: string }) {
  return message ? (
    <div className="toast" role="status">
      {message}
    </div>
  ) : null;
}

export function Missing({ title, line }: { title: string; line: string }) {
  return (
    <main className="missing">
      <h1>{title}</h1>
      <p>{line}</p>
      <a href="/" className="btn btn-lime">
        Back to the start
      </a>
    </main>
  );
}

export function Connecting({ status }: { status: string }) {
  return (
    <main className="missing">
      <p>{status === "closed" ? "Lost the room. Trying again…" : "Opening the room…"}</p>
    </main>
  );
}

export const place = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
