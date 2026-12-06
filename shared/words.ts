const words = `apple, airplane, alarm clock, alien, anchor, angel, ant, astronaut, avocado, axe, backpack, bacon, balloon,
banana, bandage, barbecue, basketball, bat, bathtub, beach, beard, bee, bicycle, birthday cake, black hole, blender,
book, boomerang, bottle, bow tie, bowling, brain, bread, bridge, broccoli, broom, bubble, bucket, bulldozer, burger,
butterfly, cactus, camel, camera, campfire, candle, cannon, car wash, carrot, castle, cat, caterpillar, chair, cheese,
chess, chicken, chimney, chocolate, circus, cloud, clown, coconut, coffee, compass, cookie, crab, crocodile, crown,
cupcake, dentist, desert, diamond, dinosaur, disco, doctor, dog, dolphin, donut, door, dragon, drum, duck, eagle,
earthquake, egg, elephant, elevator, envelope, eraser, eye, fairy, fence, fire truck, fireworks, fish, flamingo,
flashlight, flower, football, fork, fountain, fox, fridge, frog, ghost, giraffe, glasses, globe, goat, goldfish,
guitar, hairdryer, hamburger, hammer, hamster, handshake, harbor, hedgehog, helicopter, high heels, hippo, honey,
horse, hot dog, hourglass, ice cream, igloo, island, jellyfish, jigsaw, juggler, kangaroo, keyboard, kite, knight,
koala, ladder, lamp, laptop, lawn mower, lemon, lighthouse, lightning, lion, lipstick, lobster, lollipop, magnet,
mailbox, map, mask, mermaid, meteor, microphone, microwave, monkey, moon, mosquito, motorcycle, mountain, mouse,
mushroom, nest, ninja, octopus, office, onion, owl, paint, palm tree, panda, parachute, parrot, passport, peacock,
pencil, penguin, piano, pickle, pig, pillow, pineapple, pirate, pizza, plane ticket, popcorn, postcard, printer,
pumpkin, puzzle, queen, rabbit, rainbow, robot, rocket, roller coaster, sandcastle, saxophone, scarecrow, scissors,
shark, sheep, shower, skateboard, skeleton, skyscraper, sloth, snail, snake, snowman, sock, spider, sponge, spoon,
squirrel, stapler, starfish, sunflower, sunglasses, superhero, sushi, swing, sword, taco, teapot, telescope, tent,
toaster, toilet, tomato, toothbrush, tornado, tractor, traffic light, train, treasure, tree house, trophy, turtle,
umbrella, unicorn, vampire, violin, volcano, waffle, waiter, watermelon, waterfall, whale, wheelchair, windmill,
witch, wizard, yoyo, zebra, zipper, zombie`;

function list(text: string): string[] {
  return [...new Set(text.split(",").map((w) => w.trim().replace(/\s+/g, " ")).filter(Boolean))];
}

export const wordList: string[] = list(words);
