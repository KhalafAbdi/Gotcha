// Starting phrases for Chain: short, drawable, a little odd.

const phrases = `
A pigeon running the morning meeting
A cat stuck in a printer
Grandma on a skateboard
A shark at the dentist
A robot learning to dance
A snowman in a sauna
A cow on a trampoline
A wizard stuck in traffic
A giraffe wearing a scarf
A haunted vending machine
A dog doing taxes
Pizza delivered by parachute
A fish riding a bicycle
A knight afraid of spiders
The moon eating a cookie
A dragon at a birthday party
A ghost doing yoga
A banana with a mustache
A penguin on holiday
A tiny horse in a big bath
A volcano made of ice cream
A burglar stealing the sun
An octopus playing drums
A baby running a marathon
A cactus giving a hug
Two snails having a race
A pirate afraid of water
A frog in a business suit
A chicken crossing a motorway
A bear stealing a picnic
A tree with a phone
An alien buying groceries
A goat on the roof
A mermaid at the gym
A lion getting a haircut
Rain falling upwards
A sleepy superhero
A toaster in love
A vampire at the beach
A hamster driving a bus
Coffee that is too hot
A spider knitting a jumper
A king doing the dishes
A monkey on a unicycle
A sandwich with legs
A whale in a swimming pool
A dinosaur on a tiny chair
The office plant taking over
A cloud crying on a picnic
A clown at a funeral
An astronaut lost in a supermarket
A duck wearing sunglasses
A dentist with no teeth
A shoe full of soup
A teacher sleeping in class
A pig flying a plane
A broken umbrella in a storm
A mouse lifting weights
A ladder to the moon
A sheep counting people
A sad balloon
A ninja in a library
A dog walking its owner
A bee stuck in a jar of honey
A ship in a bottle in a ship
A queen eating a hot dog
A pumpkin with a headache
A crocodile brushing its teeth
A tortoise on roller skates
A lamp afraid of the dark
A potato on a first date
A family photo with a bear in it
A fridge full of socks
An owl at a disco
A cake that bites back
A tent in a hurricane
A koala on a coffee break
Spaghetti for breakfast
A fox stealing a sandwich
A tower made of cats
A lighthouse at a party
A sock looking for its twin
A horse in a phone booth
A camel in the snow
A bus full of ducks
A man arguing with a seagull
A rocket made of cardboard
A mirror that tells lies
An elephant hiding behind a tree
A hedgehog getting a hug
A sloth winning a race
A chef cooking a boot
A clock running away
A hot dog in a sleeping bag
A pineapple on a throne
A crab doing ballet
A detective following footprints
A goldfish with big plans
A tired alarm clock
A boat on a mountain
A dog in a tuxedo
A storm inside a teacup
A giant at a tea party
A bird building a house
A melting candle at a concert
A mouse scaring an elephant
A car wash for cats
The last slice of pizza
A worm with a top hat
A crowd cheering for a snail
A lazy Monday morning
Socks with sandals
A snowball fight in summer
A tiny door in a big wall
A chicken laying a golden egg
A volcano erupting popcorn
A barber shaving a lion
A train full of teddy bears
An angry teapot
A scarecrow scared of crows
A hippo in a ballet skirt
A pigeon stealing chips
A computer catching a cold
A strawberry wearing a crown
`;

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

export const chainPhrases: string[] = lines(phrases);
