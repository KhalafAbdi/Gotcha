export type GameMode = "Versus" | "Teams" | "Together" | "Hidden roles";

export interface Game {
  id: string;
  name: string;
  line: string;
  mode: GameMode;
  players: string;
  color: string;
  tilt: number;
  icon: string;
  /** How it plays, a few short steps for the hub’s Read more. */
  about: string[];
}

export const gameModes: GameMode[] = ["Versus", "Teams", "Together", "Hidden roles"];

export const games: Game[] = [
  { id: "sketch", name: "Sketch", line: "Draw it, everyone types their guess", mode: "Versus", players: "2–10", color: "var(--sky)", tilt: -6, icon: "M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3", about: ["One player picks a word and draws it.","Everyone else types guesses in the chat. The sooner you get it, the more you score.","Once someone gets it, the clock drops, so hurry.","Everyone draws once a round."] },
  { id: "chain", name: "Chain", line: "Write, draw, describe, pass it on", mode: "Together", players: "3–10", color: "var(--orange)", tilt: 5, icon: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", about: ["Everyone writes a short line to start a book.","Books pass along: draw the line you get, then the next person describes your drawing.","Draw, describe, draw… until every book has gone round.","Then flip through each book together and see where it went wrong."] },
  { id: "fuse", name: "Fuse", line: "Type a word before it blows", mode: "Versus", players: "2–10", color: "var(--pink)", tilt: -4, icon: "M11 21a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15 8l2-2M17 6l1-3M18 6h3", about: ["Whoever holds the bomb types a word containing the letters shown.","A good word passes the bomb on. Nobody knows when it blows.","If it blows on you, you lose a life.","Last one standing wins."] },
  { id: "agents", name: "Agents", line: "Two teams, one grid, clues out loud", mode: "Teams", players: "4–10", color: "var(--lime)", tilt: 6, icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", about: ["Two teams and a grid of 25 words. Each team has a spymaster.","Spymasters see which words are their team’s and give a one-word clue with a number.","The team picks words. A wrong one ends the turn, the trap word loses the round.","First team to find all its words wins."] },
  { id: "mole", name: "Mole", line: "Ask out loud, find who’s bluffing", mode: "Hidden roles", players: "3–10", color: "var(--violet)", tilt: -5, icon: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", about: ["Everyone gets the same secret place, except the mole.","Take turns asking each other questions out loud.","Find the mole before time runs out, without giving the place away.","The mole wins by staying hidden or naming the place."] },
  { id: "nightfall", name: "Nightfall", line: "The screen narrates, you argue", mode: "Hidden roles", players: "5–10", color: "var(--muted)", tilt: 4, icon: "M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z", about: ["Everyone gets a secret role: raiders, a lookout, a healer, villagers.","At night the raiders pick someone to take. The lookout and healer act in secret.","By day, argue and vote someone out.","The village wins when the raiders are gone. The raiders win when they match the rest."] },
  { id: "punchline", name: "Punchline", line: "Funniest answer wins the vote", mode: "Versus", players: "3–10", color: "var(--yellow)", tilt: -6, icon: "M4 5h16v11H9l-5 4V5zM8 10h8", about: ["Each prompt goes to two players, who write the funniest answer they can.","Everyone else votes for the better one.","Points by share of the votes. The last round counts for more.","Most points after three rounds wins."] },
  { id: "bluff", name: "Bluff", line: "Fake an answer, spot the real one", mode: "Versus", players: "3–10", color: "var(--sky)", tilt: 5, icon: "M9 9a3 3 0 1 1 4 2.8c-.6.3-1 1-1 1.7V15M12 18.5v.5M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", about: ["A strange question with a true answer.","Everyone writes a fake answer that sounds real.","Then everyone picks which answer is the truth.","Points for finding it, and for every player your fake fools."] },
  { id: "one-word", name: "One word", line: "One clue each, matches cancel", mode: "Together", players: "3–10", color: "var(--lime)", tilt: -4, icon: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z", about: ["Everyone plays together. One player guesses the secret word.","Everyone else writes a one-word clue for it.","Matching clues cancel out before the guesser sees them.","Win as many of the 13 cards as you can."] },
  { id: "dial", name: "Dial", line: "Argue out loud, turn the dial", mode: "Teams", players: "2–10", color: "var(--orange)", tilt: 6, icon: "M3 17a9 9 0 0 1 18 0M12 17l4-6M3 17h18", about: ["Two teams and a dial with two ends, like cold to hot.","The reader sees a hidden spot on the dial and gives a clue.","Their team turns the dial to where they think it is. The other team bets left or right.","Closest to the spot scores most. First to the goal wins."] },
  { id: "hunt", name: "Hunt", line: "A number is called, tap it first", mode: "Versus", players: "2–10", color: "var(--sky)", tilt: -5, icon: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5", about: ["Everyone gets the numbers 1–100, shuffled differently on each device.","A number is called. The first to tap it gets the point.","A wrong tap freezes your board for a second.","Found numbers leave the board. The last few calls are sums."] },
  { id: "jolt", name: "Jolt", line: "Wait for it, then tap", mode: "Versus", players: "2–10", color: "var(--lime)", tilt: 5, icon: "M13 2L4 14h8l-1 8 9-12h-8z", about: ["The screen says “Wait”, then turns lime and says “Now”.","The fastest tap scores most: 5, 3, 2 and 1 points.","Watch for fakes. Tap on one, or too soon, and you sit the round out.","Most points after the last round wins."] },
  { id: "pair", name: "Pair", line: "One symbol matches, find it first", mode: "Versus", players: "2–10", color: "var(--pink)", tilt: -4, icon: "M8 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM16 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z", about: ["Everyone sees the same middle card and gets a card of their own.","Exactly one symbol on your card is also on the middle card.","Tap it first to win the round. A wrong tap locks your card for a second.","First to the target wins."] },
];
