import { Suspense } from "react";
import type { PlayId } from "../../shared/play/types.ts";
import type { RoomView } from "../../shared/protocol.ts";
import { Connecting } from "../components/bits";
import { games } from "../games";
import { playScreens } from "./registry";
import type { Room } from "./types";

/** Whatever game (not Sketch) the room is playing, for this device. */
export function PlayRoute({ room, view, play }: { room: Room; view: RoomView; play: { id: PlayId; view: unknown } }) {
  const game = games.find((g) => g.id === play.id);
  const { Play } = playScreens[play.id];
  if (!game) return null;
  return (
    <Suspense fallback={<Connecting status="loading" />}>
    <Play
      key={play.id}
      game={game}
      room={room}
      view={view}
      play={play.view}
      me={view.you.playerId}
      host={view.you.role === "screen"}
      send={(move) => room.send({ t: "move", move })}
    />
    </Suspense>
  );
}
