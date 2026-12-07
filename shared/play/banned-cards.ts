/** Banned cards: the word, then the four words the talker may not say. Everyday things, nothing obscure. */
export interface BannedCard {
  word: string;
  banned: [string, string, string, string];
}

const raw = `
Pizza: cheese, Italy, slice, dough
Umbrella: rain, wet, open, handle
Coffee: cup, morning, bean, caffeine
Birthday: cake, candles, party, age
Bicycle: pedal, wheels, ride, bike
Dentist: teeth, drill, mouth, doctor
Elevator: floor, button, lift, stairs
Passport: travel, airport, country, photo
Pillow: bed, sleep, head, soft
Sunglasses: eyes, sun, dark, summer
Toothbrush: teeth, paste, morning, clean
Keyboard: type, keys, computer, letters
Volcano: lava, mountain, erupt, hot
Library: books, read, quiet, borrow
Snowman: winter, carrot, cold, build
Wedding: bride, marry, ring, dress
Breakfast: morning, eat, eggs, meal
Fridge: cold, kitchen, food, milk
Penguin: bird, ice, black, white
Ladder: climb, steps, up, roof
Alarm clock: wake, morning, ring, time
Popcorn: cinema, corn, butter, movie
Rainbow: colours, rain, sky, arc
Wallet: money, cards, pocket, cash
Candle: wax, flame, light, birthday
Holiday: vacation, trip, beach, off
Pirate: ship, treasure, parrot, sea
Microwave: heat, kitchen, food, minutes
Football: ball, goal, kick, team
Mirror: reflection, glass, look, face
Spaghetti: pasta, Italian, noodles, sauce
Helicopter: fly, blades, pilot, rotor
Hammer: nail, tool, hit, wood
Thunder: storm, lightning, loud, rain
Backpack: school, bag, carry, shoulders
Doorbell: ring, door, visitor, button
Cactus: desert, plant, spiky, water
Chess: board, king, queen, game
Ice cream: cold, cone, sweet, scoop
Headphones: music, ears, listen, sound
Traffic jam: cars, road, stuck, slow
Lighthouse: sea, light, ships, tower
Tent: camping, sleep, outside, poles
Password: login, secret, computer, letters
Calendar: date, month, days, year
Dinosaur: extinct, big, fossil, T-rex
Pancake: flat, breakfast, syrup, flip
Shark: fish, sea, teeth, fin
Spider: legs, web, eight, insect
Moon: night, sky, space, full
Postcard: send, holiday, mail, picture
Haircut: barber, scissors, short, hair
Laundry: wash, clothes, machine, dirty
Superhero: cape, powers, save, comic
Teacher: school, class, students, lesson
Sandwich: bread, lunch, ham, cheese
Bus stop: wait, ride, public, transport
Fireworks: sky, new year, bang, colours
Glasses: eyes, see, lenses, frame
Garden: flowers, grass, plants, outside
Banana: yellow, fruit, monkey, peel
Kangaroo: Australia, jump, pouch, animal
Magician: trick, rabbit, hat, magic
Zoo: animals, cage, visit, lion
Ghost: scary, dead, haunted, white
Bridge: river, cross, over, water
Piano: keys, music, play, black
Treasure: gold, pirate, chest, map
Robot: machine, metal, computer, human
Picnic: blanket, basket, park, food
Coat: winter, warm, jacket, wear
Socks: feet, shoes, pair, wear
Map: directions, find, road, country
Chocolate: sweet, brown, cocoa, bar
Office: work, desk, job, colleagues
Meeting: talk, work, room, agenda
Email: send, inbox, computer, message
Coffee break: work, rest, cup, pause
Deadline: date, finish, late, project
Lunch: eat, noon, meal, food
Printer: paper, ink, print, copy
Holiday party: work, December, Christmas, drinks
Weekend: Saturday, Sunday, free, work
Snow: white, cold, winter, flakes
Beach: sand, sea, sun, swim
Island: water, surrounded, sea, land
Taxi: car, driver, ride, pay
Airport: plane, fly, gate, travel
Train: rails, station, track, ride
Hotel: room, stay, night, bed
Camera: photo, picture, lens, click
Clock: time, hands, wall, hours
Phone: call, mobile, ring, smart
Television: TV, watch, screen, channel
Remote: TV, buttons, control, couch
Sofa: sit, couch, living room, cushions
Bathtub: water, bath, wash, bubbles
Shower: water, wash, bathroom, morning
Kitchen: cook, room, food, oven
Oven: bake, hot, kitchen, cook
Toaster: bread, toast, breakfast, pop
Kettle: water, boil, tea, hot
Tea: drink, cup, leaves, hot
Juice: orange, drink, fruit, glass
Bread: baker, slice, loaf, toast
Egg: chicken, yolk, shell, breakfast
Cheese: milk, yellow, mouse, slice
Apple: fruit, red, tree, green
Lemon: yellow, sour, fruit, juice
Strawberry: red, fruit, summer, berry
Carrot: orange, vegetable, rabbit, eat
Potato: vegetable, chips, fries, mash
Burger: bun, meat, fast food, beef
Soup: bowl, spoon, hot, liquid
Salad: lettuce, green, healthy, bowl
Cake: birthday, sweet, bake, slice
Cookie: biscuit, sweet, chocolate, bake
Honey: bee, sweet, sticky, yellow
Bee: honey, insect, sting, buzz
Butterfly: wings, insect, colourful, fly
Dog: pet, bark, puppy, walk
Cat: pet, meow, kitten, mouse
Horse: ride, saddle, animal, gallop
Cow: milk, farm, moo, animal
Elephant: trunk, big, grey, Africa
Giraffe: neck, tall, spots, Africa
Lion: king, roar, mane, cat
Monkey: banana, tree, climb, ape
Owl: bird, night, wise, hoot
Frog: green, jump, pond, toad
Snake: slither, long, hiss, reptile
Turtle: shell, slow, sea, reptile
Fish: water, swim, sea, gills
Whale: big, sea, ocean, mammal
Doctor: hospital, sick, nurse, medicine
Police: officer, crime, law, car
Firefighter: fire, truck, hose, rescue
Chef: cook, kitchen, restaurant, food
Pilot: plane, fly, cockpit, airport
Farmer: farm, animals, tractor, crops
Astronaut: space, rocket, moon, NASA
Clown: circus, funny, red nose, makeup
King: crown, queen, throne, royal
Baby: small, cry, nappy, newborn
Grandmother: old, family, granny, mother
Neighbour: next door, live, house, street
Hospital: doctor, sick, nurse, patient
School: learn, teacher, class, students
Restaurant: eat, food, waiter, menu
Supermarket: shop, food, groceries, trolley
Cinema: film, movie, screen, popcorn
Museum: art, history, old, exhibit
Park: grass, trees, walk, bench
Playground: children, swing, slide, park
Gym: exercise, workout, weights, fit
Swimming pool: water, swim, dive, lanes
Castle: king, tower, walls, old
Church: pray, God, wedding, Sunday
Farm: animals, farmer, cows, field
Forest: trees, woods, green, nature
Mountain: high, climb, peak, snow
River: water, flow, stream, bridge
Desert: sand, hot, dry, cactus
Rain: water, wet, clouds, umbrella
Sun: hot, sky, light, day
Wind: blow, air, storm, kite
Kite: fly, wind, string, sky
Balloon: air, party, float, pop
Present: gift, birthday, wrap, box
Christmas: December, Santa, tree, presents
Halloween: October, costume, scary, pumpkin
New Year: January, midnight, fireworks, party
Valentine’s Day: love, February, heart, roses
Vacuum cleaner: clean, dust, floor, hoover
Broom: sweep, floor, witch, clean
Scissors: cut, paper, sharp, blades
Pencil: write, draw, lead, eraser
Notebook: write, paper, pages, school
Guitar: strings, music, play, rock
Drum: beat, sticks, music, bang
Song: sing, music, lyrics, radio
Dance: music, move, party, feet
Book: read, pages, story, author
Newspaper: news, read, paper, daily
Selfie: photo, phone, yourself, camera
Video game: play, console, controller, screen
Puzzle: pieces, solve, jigsaw, picture
Card game: deck, cards, play, poker
Dice: roll, six, numbers, game
Bowling: ball, pins, strike, alley
Tennis: racket, ball, net, court
Basketball: hoop, ball, dribble, NBA
Skiing: snow, mountain, slope, winter
Running: fast, legs, race, jog
Marathon: run, long, race, miles
Olympics: games, medal, sports, gold
Medal: gold, win, prize, neck
Trophy: win, cup, prize, champion
Queue: line, wait, people, turn
Snoring: sleep, noise, nose, loud
Hiccups: drink, sound, stop, breathe
Sneeze: nose, cold, achoo, bless you
Yawn: tired, mouth, sleepy, bored
Tattoo: ink, skin, needle, arm
Beard: face, hair, man, shave
Toothpaste: teeth, brush, tube, mint
Shampoo: hair, wash, bottle, shower
Soap: wash, hands, bubbles, clean
Towel: dry, bath, beach, wet
Moustache: lip, hair, face, beard
Wig: hair, fake, head, bald
Crown: king, queen, head, gold
Ring: finger, wedding, gold, jewellery
Watch: time, wrist, clock, hands
Key: lock, door, open, car
Lock: key, door, close, safe
Fence: garden, wood, border, gate
Roof: house, top, tiles, rain
Window: glass, look, open, house
Chimney: smoke, roof, Santa, fire
Stairs: steps, up, down, climb
Basement: underground, house, cellar, down
Attic: roof, top, house, storage
Car: drive, wheels, road, engine
Motorbike: wheels, helmet, ride, fast
Boat: water, sail, sea, float
Rocket: space, launch, moon, fly
Tractor: farm, field, drive, farmer
Ambulance: hospital, siren, emergency, sick
Parachute: jump, plane, sky, fall
Seatbelt: car, safety, buckle, strap
Petrol station: fuel, car, fill, pump
Parking: car, space, ticket, lot
Traffic light: red, green, stop, road
Speed bump: slow, road, car, bump
`;

export const bannedCards: BannedCard[] = raw
  .trim()
  .split("\n")
  .map((line) => {
    const [word, rest] = line.split(":");
    const banned = rest.split(",").map((w) => w.trim());
    return { word: word.trim(), banned: banned as BannedCard["banned"] };
  });
