import { useParams } from "react-router";
import { Missing } from "../components/bits";
import { Phone } from "../phone/Phone";
import { hostKeyFor, isRoomCode } from "../room";
import { Screen } from "../screen/Screen";

/** The tab that made the room is the big screen; everyone else is a player on their phone. */
export function Room() {
  const code = (useParams().code ?? "").toUpperCase();
  if (!isRoomCode(code)) return <Missing title={`No room called ${code || "that"}`} line="Room codes are four letters and numbers, like KQ7P." />;
  const hostKey = hostKeyFor(code);
  return hostKey ? <Screen key={code} code={code} hostKey={hostKey} /> : <Phone key={code} code={code} />;
}
