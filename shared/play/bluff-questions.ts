// Bluff’s questions: true answers that sound made up. “word” asks what a rare word means; “blank” fills the ___.

export type BluffTopic = "word" | "history" | "animals" | "inventions" | "places" | "food" | "science" | "sport" | "origins";

export interface BluffQuestion {
  kind: "word" | "blank";
  topic: BluffTopic;
  /** The rare word, or the sentence with ___ where the answer goes. */
  text: string;
  answer: string;
}

export const bluffTopicNames: Record<BluffTopic, string> = { word: "Rare word", history: "Odd history", animals: "Animals", inventions: "Inventions", places: "Places", food: "Food", science: "Science", sport: "Sport", origins: "Where words come from" };

/** One line a question’s lines are written as: topic | text | answer. A word’s text has no ___. */
function parse(lines: string): BluffQuestion[] {
  return lines
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [topic, text, answer] = line.split("|").map((part) => part.trim());
      return { kind: text.includes("___") ? "blank" : "word", topic: topic as BluffTopic, text, answer };
    });
}

const questions = parse(`
word | Snollygoster | A shrewd, unprincipled person, especially a politician
word | Defenestration | Throwing someone out of a window
word | Petrichor | The smell of earth after rain
word | Borborygmus | A rumbling noise in your stomach
word | Callipygian | Having beautifully shaped buttocks
word | Ultracrepidarian | Someone who gives opinions on things they know nothing about
word | Absquatulate | To leave suddenly without saying goodbye
word | Bumfuzzle | To confuse or fluster someone
word | Cattywampus | Crooked, askew, not lined up
word | Collywobbles | Stomach pains, or butterflies from nerves
word | Gardyloo | A warning shout before throwing slops out of a window
word | Widdershins | Anticlockwise, against the direction of the sun
word | Taradiddle | A petty lie, or pretentious nonsense
word | Hobbledehoy | A clumsy, awkward teenage boy
word | Mumpsimus | Sticking to a mistake after it has been pointed out
word | Philtrum | The groove between your nose and upper lip
word | Glabella | The smooth skin between your eyebrows
word | Lunule | The pale half-moon at the base of a fingernail
word | Aglet | The plastic tip on the end of a shoelace
word | Ferrule | The metal band that holds the eraser on a pencil
word | Zarf | A holder for a coffee cup that has no handle
word | Tittle | The dot over a lowercase i or j
word | Octothorpe | The # symbol
word | Interrobang | A punctuation mark that is a question mark and an exclamation mark in one
word | Crapulence | Feeling sick from eating or drinking too much
word | Gongoozler | Someone who idly watches boats on a canal
word | Quockerwodger | A wooden puppet moved by strings
word | Pandiculation | Stretching and yawning at the same time
word | Sesquipedalian | Fond of using very long words
word | Apricity | The warmth of the sun in winter
word | Wabbit | Exhausted, worn out (Scottish)
word | Groak | To watch people eat, hoping they’ll offer you some
word | Jentacular | To do with breakfast
word | Lethologica | Not being able to remember the word you want
word | Tmesis | Putting a word inside another word, as in abso-bloody-lutely
word | Vexillology | The study of flags
word | Nudiustertian | To do with the day before yesterday
word | Sialoquent | Spraying spit while you talk
word | Pogonophobia | Fear of beards
word | Lalochezia | Relieving stress or pain by swearing
word | Snickersnee | A large knife used as a weapon
word | Bibliopole | Someone who deals in rare books
word | Cachinnate | To laugh loudly
word | Brabble | To argue noisily about something trivial
word | Fudgel | To pretend to work when you’re not working
word | Erinaceous | Like a hedgehog
word | Formication | The feeling of insects crawling on your skin
word | Mondegreen | A misheard song lyric
word | Flews | The droopy upper lips of a dog like a bloodhound
word | Ort | A scrap of food left over after a meal
word | Cruciverbalist | Someone who loves crossword puzzles
word | Muntin | A strip of wood between the panes of a window
word | Grawlix | The string of symbols cartoons use for swearing, like @#$%!
word | Phosphene | The lights you see when you rub your closed eyes
word | Bumbershoot | An umbrella
word | Pettifogger | A lawyer who quibbles over petty cases
word | Agelast | Someone who never laughs
word | Limerence | Being infatuated with someone
word | Overmorrow | The day after tomorrow
word | Hircine | Smelling like a goat
word | Selcouth | Strange and unfamiliar, yet marvellous
word | Psithurism | The sound of wind rustling through trees
word | Natiform | Shaped like buttocks
word | Vomitorium | A passage that lets crowds out of a stadium
word | Ombrophobia | Fear of rain
word | Tsundoku | Buying books and leaving them unread in piles
word | Scofflaw | Someone who keeps ignoring minor laws
word | Kakorrhaphiophobia | Fear of failure
history | In 1807 Napoleon was attacked by a horde of ___ | rabbits
history | In 1932 Australia fought, and lost, a war against ___ | emus
history | The shortest war in history, Britain against Zanzibar in 1896, lasted about ___ | 38 minutes
history | In the 1830s ketchup was sold as a cure for ___ | indigestion
history | Before rubber erasers, people rubbed out pencil marks with ___ | bread
history | Cleopatra lived closer in time to the Moon landing than to the building of the ___ | Great Pyramid of Giza
history | Oxford University is older than the ___ Empire | Aztec
history | The fax machine was invented before the ___ | telephone
history | In 1667 the Dutch let England keep Manhattan in exchange for the tiny spice island of ___ | Run
history | Lobster was once so cheap in America that it was fed to ___ | prisoners
history | The Eiffel Tower was only meant to stand for ___ | 20 years
history | In 1919 a flood of ___ killed 21 people in Boston | molasses
history | The first thing ever sold on eBay was a broken ___ | laser pointer
history | The world’s first webcam watched a ___ in Cambridge | coffee pot
history | Abraham Lincoln is in the National ___ Hall of Fame | wrestling
history | Tug of war was an Olympic sport until ___ | 1920
history | The 1900 Paris Olympics had an event for shooting live ___ | pigeons
history | The Great Fire of London in 1666 had only ___ recorded deaths | six
history | In 1952 Albert Einstein was offered the job of president of ___ | Israel
history | The first person to go over Niagara Falls in a barrel was a ___ | 63-year-old teacher
history | The Mona Lisa was stolen in 1911 by a ___ | handyman who worked at the Louvre
history | During World War II, Queen Elizabeth II trained as a ___ | mechanic and truck driver
history | The first known vending machine, in ancient Egypt, sold ___ | holy water
history | Woolly mammoths were still alive when the ___ was built | Great Pyramid
history | The oldest known written recipe is for ___ | beer
history | Before he wrote books, Roald Dahl was a ___ in World War II | fighter pilot
animals | A group of flamingos is called a ___ | flamboyance
animals | A group of owls is called a ___ | parliament
animals | A group of porcupines is called a ___ | prickle
animals | A group of ferrets is called a ___ | business
animals | A group of jellyfish is called a ___ | smack
animals | Wombats do ___-shaped poos | cube
animals | Sea otters ___ while they sleep so they don’t drift apart | hold hands
animals | An octopus has ___ hearts | three
animals | A shrimp’s heart is in its ___ | head
animals | Koalas have fingerprints almost the same as ___ | humans’
animals | Butterflies taste with their ___ | feet
animals | Owls can’t move their ___ | eyes
animals | A newborn kangaroo is about the size of a ___ | jelly bean
animals | In seahorses, it’s the ___ who gives birth | father
animals | Crows can recognise and remember human ___ | faces
animals | Honeybees tell each other where the flowers are by ___ | dancing
animals | Sloths can hold their breath longer than ___ | dolphins
animals | Goats have ___ pupils | rectangular
animals | A hummingbird’s heart can beat more than ___ times a minute | 1,200
animals | Pigeons have been trained to tell paintings by Monet from paintings by ___ | Picasso
animals | Tardigrades, tiny water bears, have survived being left in ___ | outer space
animals | Cats can’t taste anything ___ | sweet
animals | Starfish have no ___ | brain
animals | A Greenland shark can live for about ___ | 400 years
animals | Rats make a laughing sound when they are ___ | tickled
animals | Dolphins call each other by ___ | name
animals | Some turtles can breathe through their ___ | bottoms
animals | Sharks have been around longer than ___ | trees
animals | An axolotl can regrow its ___ | legs
animals | The national animal of Scotland is the ___ | unicorn
inventions | Bubble wrap was first meant to be sold as ___ | wallpaper
inventions | Play-Doh was first sold as a cleaner for ___ | wallpaper
inventions | The first computer bug was a real ___ | moth
inventions | The microwave oven was invented after a radar engineer’s ___ melted in his pocket | chocolate bar
inventions | Super Glue was discovered by accident while trying to make clear plastic ___ | gun sights
inventions | The chainsaw was first invented to help with ___ | childbirth
inventions | Coca-Cola was first sold as a ___ | medicine
inventions | Frisbees started out as ___ from a Connecticut bakery | pie tins
inventions | Velcro was inspired by burrs stuck in a ___ | dog’s fur
inventions | The first mechanical alarm clock in America could only ring at ___ | 4 am
inventions | Alexander Graham Bell wanted people to answer the phone by saying ___ | Ahoy
inventions | The first thing ever scanned with a barcode was a pack of ___ | chewing gum
inventions | Bluetooth is named after a Viking ___ | king
inventions | The man who designed the Pringles can had his ashes buried in a ___ | Pringles can
inventions | Kleenex tissues were first sold for wiping off ___ | makeup
inventions | Monopoly began as a game meant to show the evils of ___ | landlords
inventions | The ice lolly was invented by an ___ | 11-year-old boy
inventions | The first speeding ticket, in 1896, was for driving at ___ | 8 mph
inventions | The Slinky was invented by a ___ | naval engineer
inventions | The first toy ever advertised on TV was ___ | Mr. Potato Head
places | Australia is wider than the ___ | Moon
places | There is a town in Michigan called ___ | Hell
places | The country with the most pyramids is ___ | Sudan
places | Russia has more surface area than the dwarf planet ___ | Pluto
places | Canada has more ___ than the rest of the world put together | lakes
places | In Switzerland it’s illegal to keep just one ___ | guinea pig
places | The only letter that isn’t in any US state’s name is ___ | Q
places | The world’s shortest scheduled flight, between two Scottish islands, takes about ___ | 90 seconds
places | Lake Baikal in Siberia holds about ___ of the world’s fresh surface water | a fifth
places | The largest desert in the world is ___ | Antarctica
places | There is a city called Batman in ___ | Turkey
places | Istanbul is split between two ___ | continents
places | Alaska is the westernmost US state and also the ___ | easternmost
places | The Hawaiian pizza was invented in ___ | Canada
food | Peanuts aren’t nuts, they’re ___ | legumes
food | Strawberries aren’t really berries, but ___ are | bananas
food | Honey found in ancient Egyptian tombs was still ___ | edible
food | Most carrots were ___ before the 1600s | purple
food | In a big enough dose, nutmeg is a ___ | hallucinogen
food | A pineapple takes about ___ to grow | two years
food | Apples float because they are about a quarter ___ | air
food | A cashew grows on the outside of the ___ | cashew apple
food | Worcestershire sauce is made with fermented ___ | anchovies
food | Ripe cranberries ___ | bounce
food | Pound for pound, the most expensive spice in the world is ___ | saffron
science | Your stomach grows a new lining every ___ | few days
science | A day on Venus is longer than its ___ | year
science | Hot water can sometimes freeze faster than cold: it’s called the ___ effect | Mpemba
science | Bananas are slightly ___ | radioactive
science | The Eiffel Tower is about 15 cm taller in ___ | summer
science | A bolt of lightning is about five times hotter than the ___ | surface of the Sun
science | There are more trees on Earth than ___ in the Milky Way | stars
science | Venus spins ___ compared to most planets | backwards
science | A teaspoon of a neutron star would weigh about ___ | a billion tonnes
sport | The first sport ever played on the Moon was ___ | golf
sport | The first basketball hoops were ___ | peach baskets
sport | Early golf balls were made of leather stuffed with ___ | feathers
sport | Ice hockey pucks are ___ before a game | frozen
sport | Stockholm’s 1912 Olympics gave medals for ___ | art
origins | The word “nice” once meant ___ | foolish
origins | The word “salary” comes from the Latin for ___ | salt
origins | “Muscle” comes from the Latin for little ___ | mouse
origins | “Robot” comes from a Czech word for ___ | forced labour
origins | “Disaster” comes from the Greek for bad ___ | star
origins | “Quarantine” comes from the Italian for ___ days | forty
origins | “Avocado” comes from an Aztec word meaning ___ | testicle
origins | “Clue” comes from an old word for a ball of ___ | thread
`);

export const bluffQuestions: BluffQuestion[] = questions;
