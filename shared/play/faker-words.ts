/** Faker: a category everyone sees and things in it to draw. Each one should be drawable in a few lines. */
export interface FakerCategory {
  name: string;
  words: string[];
}

export const fakerCategories: FakerCategory[] = [
  { name: "Animals", words: ["giraffe", "kangaroo", "penguin", "elephant", "owl", "snake", "camel", "peacock", "zebra", "flamingo", "tortoise", "rabbit", "pig", "sloth"] },
  { name: "In the sea", words: ["octopus", "shark", "whale", "jellyfish", "seahorse", "starfish", "lobster", "crab", "dolphin", "anchor", "shipwreck", "pufferfish"] },
  { name: "Bugs", words: ["spider", "ladybird", "ant", "bee", "dragonfly", "caterpillar", "snail", "butterfly", "mosquito", "grasshopper", "beetle", "worm"] },
  { name: "Food", words: ["pizza", "banana", "burger", "pineapple", "spaghetti", "sushi", "popcorn", "croissant", "watermelon", "pretzel", "taco", "fried egg", "carrot", "hot dog"] },
  { name: "Sweet things", words: ["cupcake", "doughnut", "lollipop", "ice cream", "birthday cake", "candy floss", "chocolate bar", "pancakes", "waffle", "jelly", "gingerbread man", "cookie"] },
  { name: "In the kitchen", words: ["kettle", "toaster", "fork", "frying pan", "whisk", "fridge", "teapot", "rolling pin", "grater", "microwave", "blender", "corkscrew"] },
  { name: "At the beach", words: ["sandcastle", "beach umbrella", "surfboard", "seagull", "lighthouse", "sunglasses", "bucket and spade", "shell", "palm tree", "flip-flops", "deckchair", "wave"] },
  { name: "Sports", words: ["football", "tennis", "bowling", "skiing", "basketball", "golf", "boxing", "archery", "cycling", "swimming", "darts", "ice hockey", "table tennis"] },
  { name: "Getting around", words: ["bicycle", "helicopter", "submarine", "tractor", "rocket", "sailboat", "train", "hot air balloon", "skateboard", "bus", "scooter", "canoe", "fire engine"] },
  { name: "Weather and sky", words: ["rainbow", "lightning", "tornado", "snowflake", "cloud", "sun", "moon", "comet", "kite", "raindrop", "snowman", "windsock"] },
  { name: "Music", words: ["guitar", "drum", "piano", "trumpet", "microphone", "headphones", "violin", "saxophone", "harp", "maracas", "accordion", "triangle"] },
  { name: "At the office", words: ["stapler", "laptop", "coffee mug", "paperclip", "printer", "desk chair", "calendar", "sticky note", "scissors", "envelope", "whiteboard", "keyboard"] },
  { name: "Things you wear", words: ["sock", "top hat", "scarf", "glove", "boot", "tie", "bow tie", "crown", "backpack", "watch", "glasses", "raincoat"] },
  { name: "Around the house", words: ["lamp", "sofa", "clock", "bathtub", "toothbrush", "ladder", "key", "candle", "mirror", "broom", "bed", "door", "plant pot"] },
  { name: "In the garden", words: ["flower", "watering can", "wheelbarrow", "mushroom", "sunflower", "tree", "cactus", "rake", "hedgehog", "birdhouse", "garden gnome", "hose"] },
  { name: "Fairy tales", words: ["dragon", "unicorn", "wizard", "mermaid", "ghost", "castle", "treasure chest", "magic wand", "fairy", "troll", "witch’s hat", "glass slipper"] },
  { name: "Space", words: ["alien", "planet", "astronaut", "satellite", "telescope", "flying saucer", "star", "black hole", "moon landing", "space station", "meteor", "Saturn"] },
  { name: "Jobs", words: ["firefighter", "chef", "doctor", "painter", "farmer", "police officer", "dentist", "pilot", "mechanic", "teacher", "clown", "diver"] },
  { name: "The body", words: ["nose", "ear", "foot", "hand", "eye", "tooth", "skeleton", "brain", "heart", "moustache", "beard", "knee"] },
  { name: "Places", words: ["bridge", "hospital", "school", "playground", "windmill", "tent", "igloo", "pyramid", "skyscraper", "volcano", "island", "zoo"] },
  { name: "Toys and games", words: ["yo-yo", "teddy bear", "dice", "balloon", "jigsaw", "rubber duck", "chess", "spinning top", "slide", "trampoline", "robot", "marbles"] },
  { name: "Tools", words: ["hammer", "saw", "screwdriver", "spanner", "drill", "paintbrush", "tape measure", "shovel", "axe", "magnet", "padlock", "torch"] },
  { name: "Celebrations", words: ["pumpkin", "Christmas tree", "present", "candy cane", "fireworks", "party hat", "piñata", "wedding ring", "confetti", "Easter egg", "balloon arch", "trophy"] },
  { name: "Plants and nature", words: ["mountain", "waterfall", "leaf", "acorn", "palm leaf", "river", "cave", "pine cone", "rose", "four-leaf clover", "bamboo", "desert"] },
];
