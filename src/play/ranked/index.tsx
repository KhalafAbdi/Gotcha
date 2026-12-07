import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { PlayerInfo } from "../../../shared/protocol.ts";
import { rankedPoints, type RankedShownTopic, type RankedView } from "../../../shared/play/ranked.ts";
import { cleanRankedSettings, defaultRankedSettings, rankedChoices, type RankedSettings } from "../../../shared/play/ranked-settings.ts";
import { Avatar, place, Timer } from "../../components/bits";
import { confirmEnd, GameBar } from "../../components/GameBar";
import { GameOver } from "../../components/GameOver";
import { NumberSelect, SettingRow, SetupSheet } from "../../components/SetupSheet";
import { useSecondsLeft } from "../../net";
import { RaceScores } from "../race-bits";
import type { PlayProps, PlayScreens, SetupProps } from "../types";
import "./ranked.css";

const icons = {
  laps: "M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
};

function RankedSetup({ game, initial, players, onClose, onStart }: SetupProps<RankedSettings>) {
  const [s, setS] = useState<RankedSettings>(() => cleanRankedSettings(initial ?? defaultRankedSettings));
  const n = Math.max(players, 3);
  return (
    <SetupSheet
      game={game}
      blurb="One player ranks five things in secret. Everyone else guesses their order."
      players={players}
      minPlayers={3}
      maxPlayers={10}
      problem={null}
      onReset={() => setS(defaultRankedSettings)}
      onStart={() => onStart(cleanRankedSettings(s))}
      onClose={onClose}
    >
      <SettingRow id="ranked-laps" icon={icons.laps} label="Rounds" hint={`Everyone judges in turn: ${n * s.laps} rounds`}>
        <NumberSelect id="ranked-laps" value={s.laps} options={rankedChoices.laps} format={(x) => (x === 1 ? "Once round" : "Twice round")} onChange={(laps) => setS({ ...s, laps })} />
      </SettingRow>
      <SettingRow id="ranked-time" icon={icons.time} label="Time to rank" hint="Each round">
        <NumberSelect id="ranked-time" value={s.rankTime} options={rankedChoices.rankTime} format={(x) => `${x} s`} onChange={(rankTime) => setS({ ...s, rankTime })} />
      </SettingRow>
    </SetupSheet>
  );
}

const away = { connected: false, name: "?", color: "#6f6a82" };
const start = [0, 1, 2, 3, 4];

function moved(order: number[], from: number, to: number): number[] {
  const out = order.slice();
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}

/** Five things to drag into order, with up and down buttons for anyone who can’t drag. */
function Ranker({ topic, initial, locked, onOrder, onLock }: { topic: RankedShownTopic; initial: number[]; locked: boolean; onOrder: (o: number[]) => void; onLock: (o: number[], lock: boolean) => void }) {
  const [order, setOrder] = useState(initial);
  const [drag, setDrag] = useState<{ from: number; dy: number; pitch: number } | null>(null);
  const startY = useRef(0);
  const list = useRef<HTMLOListElement>(null);
  const refocus = useRef<number | null>(null);

  // Keep the keyboard on the thing that just moved.
  useEffect(() => {
    if (refocus.current === null) return;
    list.current?.querySelector<HTMLElement>(`[data-item="${refocus.current}"]`)?.focus();
    refocus.current = null;
  }, [order]);

  function commit(next: number[]) {
    setOrder(next);
    onOrder(next);
  }

  function key(e: ReactKeyboardEvent<HTMLLIElement>, i: number) {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (!locked) onLock(order, true);
      return;
    }
    if (locked) return;
    const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    if (to < 0 || to >= order.length || to === i) return;
    refocus.current = order[i];
    commit(moved(order, i, to));
  }

  const target = drag ? Math.max(0, Math.min(order.length - 1, Math.round(drag.from + drag.dy / drag.pitch))) : -1;

  function down(e: ReactPointerEvent<HTMLLIElement>, i: number) {
    if (locked || (e.target as HTMLElement).closest("button") || (e.pointerType === "mouse" && e.button !== 0)) return;
    const rows = list.current?.children;
    if (!rows || rows.length < 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startY.current = e.clientY;
    setDrag({ from: i, dy: 0, pitch: (rows[1] as HTMLElement).offsetTop - (rows[0] as HTMLElement).offsetTop });
  }

  function up() {
    if (!drag) return;
    if (target !== drag.from) commit(moved(order, drag.from, target));
    setDrag(null);
  }

  function shift(i: number) {
    if (!drag || i === drag.from) return 0;
    if (drag.from < i && i <= target) return -drag.pitch;
    if (target <= i && i < drag.from) return drag.pitch;
    return 0;
  }

  return (
    <div className="ranked-ranker">
      <span className="ranked-end ranked-end-top">{topic.top}</span>
      <ol ref={list} className={`ranked-list${drag ? " ranked-list-drag" : ""}`} aria-label={`${topic.title}, ${topic.top.toLowerCase()} first`}>
        {order.map((item, i) => {
          const name = topic.items[item];
          const dragging = drag?.from === i;
          return (
            <li
              key={item}
              data-item={item}
              tabIndex={0}
              aria-label={`${i + 1}: ${name}`}
              aria-describedby="ranked-keys"
              onKeyDown={(e) => key(e, i)}
              className={`ranked-row${dragging ? " ranked-row-drag" : ""}${locked ? " ranked-row-locked" : ""}`}
              style={{ transform: dragging ? `translateY(${drag.dy}px)` : `translateY(${shift(i)}px)` }}
              onPointerDown={(e) => down(e, i)}
              onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - startY.current })}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
            >
              <span className="ranked-pos">{i + 1}</span>
              <span className="ranked-item">{name}</span>
              {locked ? null : (
                <span className="ranked-moves">
                  <button type="button" tabIndex={-1} className="ranked-move" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => commit(moved(order, i, i - 1))}>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                      <path d="M6 15l6-6 6 6" />
                    </svg>
                  </button>
                  <button type="button" tabIndex={-1} className="ranked-move" aria-label={`Move ${name} down`} disabled={i === order.length - 1} onClick={() => commit(moved(order, i, i + 1))}>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <span className="ranked-end">{topic.bottom}</span>
      <span id="ranked-keys" className="ranked-keys">
        {locked ? "Waiting for the others" : "Drag to reorder, or use the arrow keys. Enter locks in."}
      </span>
      <div className="ranked-lock">
        {locked ? (
          <>
            <span className="ranked-locked">Locked in</span>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => onLock(order, false)}>
              Change
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-lime ranked-lock-btn" onClick={() => onLock(order, true)}>
            Lock in
          </button>
        )}
      </div>
    </div>
  );
}

function RankedGame({ game, room, view, play, me, host, send }: PlayProps<RankedView>) {
  const left = useSecondsLeft(play.endsAt, room.serverNow);
  const byId = new Map<string, PlayerInfo>(view.players.map((p) => [p.id, p]));
  const info = (id: string): PlayerInfo => byId.get(id) ?? { id, ...away };
  const name = (id: string) => (id === me ? "You" : info(id).name);
  const s = play.settings;
  const topic = play.topic;
  const judge = play.judge;
  const r = play.result;
  const seated = play.role !== "watch";

  const title =
    play.phase === "over" ? "Game over" : play.role === "judge" && play.phase === "rank" ? "You’re the judge" : `Round ${play.round} of ${play.rounds}`;
  const line = `${play.rounds} rounds · ${s.rankTime} s to rank`;

  const rows = play.players.map((p) => {
    const g = r?.guesses.find((x) => x.by === p.id);
    return {
      id: p.id,
      score: p.score,
      left: p.left,
      note:
        play.phase === "rank"
          ? p.id === judge
            ? p.locked
              ? "judge, locked in"
              : "judge"
            : p.locked
              ? "locked in"
              : "ranking"
          : play.phase === "reveal" && r
            ? p.id === r.judge
              ? `judge, +${r.judgePoints}`
              : g
                ? `${g.right} right, +${g.points}`
                : "no order"
            : `${p.hits} in the right spot`,
      hot: play.phase === "reveal" && !!r && (p.id === r.judge ? r.judgePoints > 0 : (g?.points ?? 0) > 0),
    };
  });

  const ranked = play.players.map((p) => ({ ...info(p.id), score: p.score })).sort((a, b) => b.score - a.score);
  const reader = [...play.players].sort((a, b) => b.hits - a.hits)[0];
  const open = [...play.players].sort((a, b) => b.read - a.read)[0];
  const lower = (id: string) => (id === me ? "you" : info(id).name);
  const kicker = [reader && reader.hits ? `Mind reader: ${lower(reader.id)}` : null, open && open.read ? `Open book: ${lower(open.id)}` : null].filter(Boolean).join(" · ");

  const myGuess = r?.guesses.find((g) => g.by === me);
  const chip =
    play.phase === "reveal" && r
      ? r.void
        ? { cls: "race-chip-quiet", text: r.judge === me ? "You didn’t rank these" : "The judge didn’t rank these" }
        : r.judge === me
          ? r.judgePoints
            ? { cls: "race-chip-good", text: `${r.judgePoints} read you, +${r.judgePoints}` }
            : { cls: "race-chip-quiet", text: `Nobody got ${rankedPoints.judgeNeeds} right` }
          : myGuess
            ? myGuess.right === 5
              ? { cls: "race-chip-good", text: `All five, +${myGuess.points}` }
              : myGuess.points
                ? { cls: "race-chip-good", text: `${myGuess.right} right, +${myGuess.points}` }
                : { cls: "race-chip-bad", text: "None right" }
            : seated
              ? { cls: "race-chip-quiet", text: "No order sent" }
              : null
      : null;

  const others = play.players.filter((p) => !p.left);
  const judgeName = judge ? (judge === me ? "you" : info(judge).name) : "";

  return (
    <div className="game ranked">
      <GameBar game={game} title={title} line={line} onEnd={host ? () => confirmEnd(game.name, play.phase === "over") && room.send({ t: "end" }) : undefined} />
      <div className="race-body">
        <section className="race-stage ranked-stage" aria-label="Ranked">
          {topic && play.phase === "rank" ? (
            <>
              <div className="ranked-top">
                <div className="ranked-heads">
                  <h2 className="ranked-title">{topic.title}</h2>
                  {judge ? (
                    <span className="ranked-judge">
                      <Avatar player={info(judge)} size={28} />
                      {play.role === "judge" ? "Your own order. You score when others read you right." : `How did ${judgeName} rank these?`}
                    </span>
                  ) : null}
                </div>
                <Timer seconds={left} size={56} />
              </div>
              {seated ? (
                <Ranker
                  key={`${play.round}`}
                  topic={topic}
                  initial={play.mine ?? start}
                  locked={play.myLocked}
                  onOrder={(order) => send({ t: "rank", order, lock: false })}
                  onLock={(order, lock) => send({ t: "rank", order, lock })}
                />
              ) : (
                <ul className="ranked-shown" aria-label="The five">
                  {topic.items.map((item) => (
                    <li key={item} className="ranked-chip">
                      {item}
                    </li>
                  ))}
                </ul>
              )}
              <div className="ranked-status">
                <span className="ranked-hint">
                  {play.locked} of {play.lockers} locked in
                </span>
                <div className="ranked-done-row">
                  {others.map((p) => (
                    <span key={p.id} className={`ranked-done${p.locked ? " ranked-done-on" : ""}`} title={name(p.id)}>
                      <Avatar player={info(p.id)} size={28} />
                    </span>
                  ))}
                </div>
                {host ? (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ t: "next" })}>
                    Reveal now
                  </button>
                ) : null}
              </div>
            </>
          ) : topic && play.phase === "reveal" && r ? (
            <>
              <div className="ranked-top">
                <div className="ranked-heads">
                  <h2 className="ranked-title">{topic.title}</h2>
                  <span className="ranked-judge">
                    <Avatar player={info(r.judge)} size={28} />
                    {r.judge === me ? "Your order next to the room’s" : `${info(r.judge).name}’s order next to the room’s`}
                  </span>
                </div>
              </div>
              <div className="race-note">{chip ? <span key={chip.text} className={`race-chip ${chip.cls}`}>{chip.text}</span> : null}</div>
              {r.void ? null : (
                <div className="ranked-board" role="table" aria-label="Orders">
                  <div className="ranked-board-row ranked-board-head" role="row">
                    <span role="columnheader" className="ranked-pos-head">
                      <span className="sr-only">Spot</span>
                    </span>
                    <span role="columnheader">{r.judge === me ? "You" : info(r.judge).name}</span>
                    <span role="columnheader">The room</span>
                  </div>
                  {r.order.map((item, i) => {
                    const mineRight = myGuess?.order[i] === item;
                    const myPos = myGuess ? myGuess.order.indexOf(item) : -1;
                    return (
                      <div key={item} className="ranked-board-row" role="row">
                        <span role="cell" className="ranked-pos">
                          {i + 1}
                        </span>
                        <span role="cell" className={`ranked-cell ranked-cell-judge${mineRight ? " ranked-cell-right" : ""}`}>
                          <span className="ranked-cell-text">{topic.items[item]}</span>
                          <span className="ranked-cell-note">
                            {r.hits[i]} of {r.guesses.length} got it{myGuess && !mineRight ? ` · you said ${place(myPos + 1)}` : ""}
                          </span>
                        </span>
                        <span role="cell" className={`ranked-cell${r.room[i] === item ? " ranked-cell-same" : ""}`}>
                          <span className="ranked-cell-text">{topic.items[r.room[i]]}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <span className="ranked-ends">
                {topic.top} at the top, {topic.bottom.toLowerCase()} at the bottom
              </span>
              {host ? (
                <button type="button" className="btn btn-lime ranked-host" onClick={() => send({ t: "next" })}>
                  {play.round < play.rounds ? "Next round" : "See scores"}
                </button>
              ) : null}
            </>
          ) : null}
        </section>
        <aside className="race-side">
          <span className="race-side-head">Scores</span>
          <RaceScores rows={rows} info={info} me={me} />
        </aside>
      </div>
      {play.phase === "over" ? (
        <GameOver
          ranked={ranked}
          me={me}
          kicker={kicker || `${play.rounds} rounds`}
          host={host}
          onBack={() => room.send({ t: "end" })}
          onAgain={() => room.send({ t: "begin", game: "ranked", settings: view.playSettings.ranked ?? s })}
        />
      ) : null}
    </div>
  );
}

export const screens: PlayScreens = { Setup: RankedSetup, Play: RankedGame };
