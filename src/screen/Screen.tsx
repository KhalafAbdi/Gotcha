import { useEffect, useMemo } from "react";
import { Connecting, Missing, Toast, useToast } from "../components/bits";
import { useRoom } from "../net";
import { savedIdentity, saveIdentity } from "../room";
import { PlayRoute } from "../play/PlayRoute";
import { SketchGame } from "../sketch/SketchGame";
import { Lobby } from "./Lobby";

export function Screen({ code, hostKey }: { code: string; hostKey: string }) {
  const hello = useMemo(() => ({ role: "screen" as const, hostKey, player: savedIdentity(code) }), [code, hostKey]);
  const room = useRoom(code, hello, { onJoined: (playerId, name) => saveIdentity(code, { playerId, name }) });
  const [toast, say] = useToast();

  useEffect(() => {
    if (room.notice) say(room.notice.message);
  }, [room.notice, say]);

  if (room.fatal) return <Missing title={room.fatal} line="Make a new room from the start page." />;
  if (!room.view) return <Connecting status={room.status} />;

  return (
    <>
      {room.view.play ? <PlayRoute room={room} view={room.view} play={room.view.play} /> : room.view.game ? <SketchGame room={room} view={room.view} game={room.view.game} /> : <Lobby room={room} view={room.view} say={say} />}
      <Toast message={toast} />
    </>
  );
}
