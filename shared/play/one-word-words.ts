/** Secret words for One word: things a team can clue with one word each. */

const words = `airport, alarm, album, alien, ambulance, anchor, angel, ant, apple, apron, aquarium, arrow, astronaut, attic,
avalanche, avocado, baby, backpack, bacon, badge, bakery, balcony, ballet, balloon, banana, band, bank, barbecue, barn,
basement, basket, bat, bathtub, battery, beach, beard, bed, bee, beer, bell, belt, bicycle, bikini, bird, birthday,
blanket, blizzard, bone, book, boot, bottle, bowling, box, brain, bread, breakfast, bride, bridge, broom, bubble,
bucket, butterfly, button, cabin, cactus, cake, calendar, camel, camera, campfire, canal, candle, candy, cannon, canoe,
captain, car, carpet, carrot, castle, cat, cave, ceiling, chain, chair, chalk, champagne, cheese, chef, cherry, chess,
chicken, chimney, chocolate, church, circus, city, cliff, clock, cloud, clown, coach, coat, coconut, coffee, coin,
comb, comet, compass, computer, concert, cookie, coral, corn, cow, crab, crayon, crocodile, crown, cucumber, curtain,
cushion, dance, dentist, desert, desk, diamond, diary, dice, dinosaur, doctor, dog, doll, dolphin, donkey, door,
dragon, dream, dress, drum, duck, eagle, earthquake, egg, elephant, elevator, engine, envelope, eraser, factory, fairy,
farm, feather, fence, ferry, festival, fireworks, fish, flag, flamingo, flashlight, flute, fog, forest, fork, fountain,
fox, fridge, frog, funeral, garage, garden, garlic, ghost, gift, giraffe, glacier, glass, glove, glue, goat, gold,
gorilla, grandmother, grape, grass, guitar, hammer, hamster, harbour, harp, hat, hedgehog, helicopter, helmet, hippo,
holiday, honey, horse, hospital, hotel, hurricane, ice, igloo, island, jacket, jam, jeans, jellyfish, jewel, judge,
jungle, kangaroo, kettle, key, keyboard, king, kitchen, kite, knife, ladder, lake, lamp, lemon, letter, library,
lighthouse, lion, lipstick, lizard, lobster, lock, magic, magnet, mailbox, map, marathon, market, mask, medal,
mermaid, microphone, milk, mirror, money, monkey, moon, mosquito, motorbike, mountain, mouse, moustache, museum,
mushroom, music, nail, necklace, needle, nest, newspaper, ninja, nose, nurse, ocean, octopus, office, onion, orange,
orchestra, owl, oyster, painter, palace, pancake, panda, paper, parachute, parrot, party, passport, peach, peanut,
pearl, pencil, penguin, pepper, perfume, piano, picnic, pig, pillow, pilot, pineapple, pirate, pizza, planet, plate,
playground, pocket, police, pond, popcorn, postcard, potato, prison, pumpkin, puppet, puzzle, pyramid, queen, rabbit,
radio, rain, rainbow, razor, receipt, restaurant, ring, river, robot, rocket, roof, rose, sailor, salad, salt, sand,
sandwich, saturday, sauna, saxophone, scarf, school, scissors, scorpion, sea, secret, shadow, shark, sheep, shell,
ship, shoe, shower, skeleton, ski, skull, sleep, slipper, smoke, snail, snake, snow, soap, sock, sofa, soldier, soup,
spaghetti, spider, sponge, spoon, spring, squirrel, stadium, star, statue, storm, strawberry, submarine, sugar, suit,
summer, sun, sunglasses, supermarket, surfing, swan, sweater, swimming, sword, table, taxi, tea, teacher, teeth,
telescope, television, tennis, tent, theatre, thunder, ticket, tiger, toast, toilet, tomato, tongue, tooth, torch,
tornado, tower, tractor, traffic, train, treasure, tree, trumpet, tunnel, turtle, umbrella, unicorn, university,
vacuum, valley, vampire, vase, violin, volcano, waiter, wallet, war, watch, waterfall, wave, wedding, whale, wheel,
whistle, wig, window, wine, winter, witch, wizard, wolf, wool, yoghurt, zebra, zombie, zoo`;

function parse(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(",")) {
    const word = raw.trim().replace(/\s+/g, " ");
    if (!word || seen.has(word)) continue;
    seen.add(word);
    out.push(word);
  }
  return out;
}

export const oneWordWords: string[] = parse(words);
