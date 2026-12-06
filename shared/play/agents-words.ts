// Words for Agents: single words, many with two meanings, short enough to fit a card.

const text = `anchor, angel, apple, arm, arrow, atlas, attic, avalanche, axe, baby, badge, bag, ball, balloon, banana, band,
bank, bar, bark, barrel, base, bat, battery, beach, beam, bean, bear, beard, bed, bee, bell, belt, bench, berry, bike,
bill, bird, blade, blanket, block, board, boat, bolt, bomb, bone, book, boot, bottle, bow, bowl, box, brain, branch,
brick, bridge, brush, bubble, bucket, bug, bulb, bull, bus, butter, button, cabin, cable, cake, camel, camera, camp,
can, candle, cannon, canvas, cap, captain, car, card, carpet, carrot, cart, castle, cat, cave, cell, chain, chair,
chalk, charge, check, cheese, chest, chicken, chip, circle, circus, city, claw, cliff, clock, cloud, club, coach,
coal, coast, coat, code, coffee, coin, cold, comet, compass, cone, cook, copper, coral, cord, cork, corn, court, cow,
crab, crane, crash, crow, crown, crystal, cup, curtain, cycle, dance, dart, date, deck, desert, diamond, dice,
dinosaur, disk, doctor, dog, doll, dolphin, door, dough, dragon, drain, dream, dress, drill, drop, drum, duck, dust,
eagle, ear, earth, echo, egg, engine, eye, face, fair, fan, farm, feather, fence, field, file, film, fire, fish, flag,
flame, flash, flood, floor, flower, flute, fly, fog, foot, forest, fork, fort, fountain, fox, frame, frog, frost,
game, garden, gas, gate, gear, ghost, giant, gift, glass, glove, goal, gold, golf, goose, grape, grass, ground, guard,
guitar, gum, hair, hammer, hand, harbour, hat, hawk, head, heart, hedge, helmet, hero, hill, hole, honey, hook, horn,
horse, hospital, hotel, house, ice, iron, island, ivory, jacket, jam, jar, jaw, jet, jewel, judge, jungle, key, kid,
king, kitchen, kite, knife, knight, knot, ladder, lake, lamp, lap, laser, lawn, lead, leaf, leather, lemon, letter,
lid, light, lime, line, link, lion, lock, log, loop, magnet, mail, map, marble, march, mask, match, maze, medal,
mercury, mile, milk, mill, mine, mint, mirror, mole, money, monkey, moon, moss, mouse, mouth, mud, mug, nail, needle,
nest, net, night, note, nurse, nut, oak, ocean, octopus, oil, olive, onion, opera, orange, organ, owl, page, paint,
palm, pan, paper, park, party, pass, paste, peach, pearl, pen, pepper, piano, pie, pig, pilot, pin, pipe, pirate, pit,
pitch, plane, planet, plant, plate, plot, pocket, poison, pole, police, pool, port, post, pot, press, prince, pump,
pupil, queen, rabbit, race, radio, rail, rain, ram, ranch, ray, record, ring, river, road, robot, rock, rocket, roll,
roof, room, root, rope, rose, round, ruler, saddle, safe, sail, salt, sand, satellite, saw, scale, school, screen,
seal, seed, shadow, shark, sheep, shell, ship, shoe, shop, shot, sink, skate, skull, sky, slip, smoke, snake, snow,
soap, sock, soldier, soul, spark, spell, spider, spike, spine, spirit, sponge, spoon, spot, spring, spy, square,
stable, staff, stage, stamp, star, station, steam, steel, stick, stone, storm, straw, stream, string, sugar, suit,
sun, swan, sweater, swing, switch, sword, table, tag, tail, tank, tap, tea, team, tear, temple, tent, thread, throne,
thumb, ticket, tide, tie, tiger, time, tire, toast, tooth, torch, tower, track, train, trap, tree, triangle, trip,
truck, trunk, tube, tunnel, turkey, turtle, twin, umbrella, unicorn, vacuum, van, vase, violin, volcano, wagon, wall,
war, watch, water, wave, web, well, whale, wheel, whip, whistle, wind, window, wing, wire, witch, wolf, wood, wool,
worm, yard, zebra, zero`;

function list(text: string): string[] {
  return [...new Set(text.split(",").map((w) => w.trim()).filter(Boolean))];
}

export const agentsWords = list(text);
