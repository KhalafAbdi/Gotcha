/** Ranked topics: five things to put in order, with what the top and the bottom of the list mean. */
export interface RankedTopic {
  id: string;
  title: string;
  top: string;
  bottom: string;
  items: string[];
}

type Row = [title: string, top: string, bottom: string, items: [string, string, string, string, string]];

const rows: Row[] = [
  // Home
  ["Worst chores", "Worst", "Least bad", ["Ironing", "Washing up", "Hoovering", "Laundry", "Taking the bins out"]],
  ["Best rooms in a house", "Best", "Worst", ["Kitchen", "Bedroom", "Living room", "Bathroom", "Garden"]],
  ["Most annoying household sounds", "Most annoying", "Least", ["Dripping tap", "Smoke alarm low battery", "Neighbour’s drill", "Fridge humming", "Squeaky door"]],
  ["Best things to find in a coat pocket", "Best", "Worst", ["A banknote", "A lost earbud", "An old receipt", "A sweet", "A used tissue"]],
  ["Hardest things to assemble", "Hardest", "Easiest", ["Flat-pack wardrobe", "Tent", "Bunk bed", "Trampoline", "Office chair"]],
  ["Best pets", "Best", "Worst", ["Dog", "Cat", "Rabbit", "Goldfish", "Tortoise"]],

  // Food and drink
  ["Best pizza toppings", "Best", "Worst", ["Pepperoni", "Mushrooms", "Pineapple", "Olives", "Extra cheese"]],
  ["Best breakfasts", "Best", "Worst", ["Full fry-up", "Porridge", "Pancakes", "Avocado toast", "Cereal"]],
  ["Best crisps flavours", "Best", "Worst", ["Salted", "Cheese and onion", "Salt and vinegar", "Paprika", "Sour cream"]],
  ["Best sandwich fillings", "Best", "Worst", ["Cheese and pickle", "Egg mayo", "BLT", "Tuna sweetcorn", "Chicken club"]],
  ["Best potato forms", "Best", "Worst", ["Chips", "Mash", "Roast potatoes", "Baked potato", "Hash browns"]],
  ["Best hot drinks", "Best", "Worst", ["Coffee", "Tea", "Hot chocolate", "Chai latte", "Hot water with lemon"]],
  ["Best ice cream flavours", "Best", "Worst", ["Vanilla", "Chocolate", "Mint choc chip", "Strawberry", "Salted caramel"]],
  ["Best takeaways", "Best", "Worst", ["Pizza", "Curry", "Sushi", "Burgers", "Kebab"]],
  ["Best biscuits to dunk", "Best", "Worst", ["Digestive", "Ginger nut", "Chocolate chip cookie", "Shortbread", "Rich tea"]],
  ["Best things on toast", "Best", "Worst", ["Butter", "Beans", "Peanut butter", "Jam", "Marmite"]],
  ["Worst foods to eat on a first date", "Worst", "Safest", ["Spaghetti", "Ribs", "Garlic bread", "Corn on the cob", "Lobster"]],
  ["Best cheeses", "Best", "Worst", ["Cheddar", "Brie", "Mozzarella", "Halloumi", "Blue cheese"]],
  ["Best fruits", "Best", "Worst", ["Mango", "Apple", "Banana", "Strawberry", "Pineapple"]],
  ["Best birthday cakes", "Best", "Worst", ["Chocolate fudge", "Carrot cake", "Victoria sponge", "Cheesecake", "Red velvet"]],
  ["Best pasta shapes", "Best", "Worst", ["Spaghetti", "Penne", "Fusilli", "Lasagne sheets", "Farfalle"]],
  ["Most overrated foods", "Most overrated", "Least", ["Avocado", "Truffle", "Kale", "Oysters", "Caviar"]],

  // Work
  ["Best office snacks", "Best", "Worst", ["Fruit bowl", "Biscuit tin", "Leftover cake", "Nuts", "Crisps"]],
  ["Most annoying meeting habits", "Most annoying", "Least", ["Running over time", "Camera off", "Reply-all", "Typing loudly", "“Can everyone see my screen?”"]],
  ["Best days of the week", "Best", "Worst", ["Monday", "Wednesday", "Thursday", "Friday", "Saturday"]],
  ["Best office perks", "Best", "Worst", ["Free lunch", "Four-day week", "Gym membership", "Bring your dog", "Free coffee"]],
  ["Most useful office supplies", "Most useful", "Least", ["Sticky notes", "Stapler", "Highlighter", "Paper clips", "Whiteboard pen"]],
  ["Worst things to hear from your boss", "Worst", "Least bad", ["“Got a minute?”", "“Quick favour”", "“Let’s circle back”", "“We need to talk”", "“Per my last email”"]],
  ["Best places to work from", "Best", "Worst", ["Office", "Kitchen table", "Café", "Bed", "Train"]],
  ["Most important things in a job", "Most important", "Least", ["Pay", "Nice colleagues", "Short commute", "Interesting work", "Flexible hours"]],
  ["Best ways to start the work day", "Best", "Worst", ["Strong coffee", "Clearing emails", "Chat in the kitchen", "A quick walk", "Straight into a meeting"]],
  ["Worst office crimes", "Worst", "Least bad", ["Stealing lunch", "Microwaving fish", "Empty milk back in the fridge", "Loud phone calls", "Not refilling the printer"]],
  ["Best team-building activities", "Best", "Worst", ["Escape room", "Pub quiz", "Cooking class", "Go-karting", "Trust falls"]],
  ["Best email sign-offs", "Best", "Worst", ["Best", "Cheers", "Kind regards", "Thanks", "Sent from my phone"]],

  // Travel and out and about
  ["Best holiday types", "Best", "Worst", ["Beach", "City break", "Skiing", "Camping", "Cruise"]],
  ["Worst seats on a plane", "Worst", "Least bad", ["Middle seat", "By the toilets", "Back row", "Next to a crying baby", "Aisle seat"]],
  ["Best ways to get to work", "Best", "Worst", ["Walk", "Bike", "Car", "Bus", "Train"]],
  ["Worst travel moments", "Worst", "Least bad", ["Lost luggage", "Missed flight", "Food poisoning", "Sunburn on day one", "Losing your passport"]],
  ["Best things about a hotel", "Best", "Worst", ["Breakfast buffet", "Pool", "Big bed", "Room service", "Tiny toiletries"]],
  ["Best places to people-watch", "Best", "Worst", ["Airport", "Café window", "Train station", "Park bench", "Supermarket"]],
  ["Best road trip snacks", "Best", "Worst", ["Crisps", "Sweets", "Sandwiches", "Fruit", "Petrol station sausage roll"]],

  // Fun and free time
  ["Best board games", "Best", "Worst", ["Monopoly", "Chess", "Scrabble", "Cluedo", "Snakes and ladders"]],
  ["Best superpowers", "Best", "Worst", ["Flying", "Invisibility", "Mind reading", "Time travel", "Teleporting"]],
  ["Best ways to spend a lazy Sunday", "Best", "Worst", ["Long lie-in", "Roast dinner", "Long walk", "Box set binge", "Seeing friends"]],
  ["Best sports to watch", "Best", "Worst", ["Football", "Tennis", "Formula 1", "Athletics", "Golf"]],
  ["Best party games", "Best", "Worst", ["Charades", "Musical chairs", "Twister", "Pass the parcel", "Karaoke"]],
  ["Best film genres", "Best", "Worst", ["Comedy", "Horror", "Action", "Romance", "Documentary"]],
  ["Best seasons", "Best", "Worst", ["Spring", "Summer", "Autumn", "Winter", "Christmas week"]],
  ["Best ways to celebrate a birthday", "Best", "Worst", ["Big party", "Nice dinner", "Quiet night in", "Day trip", "Ignore it completely"]],
  ["Best playground equipment", "Best", "Worst", ["Swings", "Slide", "Roundabout", "Climbing frame", "Seesaw"]],
  ["Best things to do in the snow", "Best", "Worst", ["Snowball fight", "Sledging", "Build a snowman", "Snow angels", "Stay inside"]],
  ["Best hobbies to pick up", "Best", "Worst", ["Baking", "Running", "Knitting", "Guitar", "Gardening"]],
  ["Most fun theme park rides", "Most fun", "Least", ["Rollercoaster", "Log flume", "Dodgems", "Haunted house", "Teacups"]],
  ["Best things to collect", "Best", "Worst", ["Stamps", "Vinyl records", "Trainers", "Fridge magnets", "Houseplants"]],

  // Everyday life
  ["Most useful inventions", "Most useful", "Least", ["Phone", "Washing machine", "Fridge", "Toilet paper", "Light bulb"]],
  ["Worst things to forget", "Worst", "Least bad", ["Keys", "Phone charger", "Wallet", "Someone’s birthday", "Your password"]],
  ["Most annoying phone things", "Most annoying", "Least", ["1% battery", "Autocorrect", "Cracked screen", "No signal", "Storage full"]],
  ["Best smells", "Best", "Worst", ["Fresh bread", "Cut grass", "Coffee", "Rain", "Clean laundry"]],
  ["Worst smells", "Worst", "Least bad", ["Wet dog", "Bins in summer", "Burnt toast", "Old trainers", "Fish market"]],
  ["Best sounds", "Best", "Worst", ["Rain on a window", "Waves", "A cat purring", "Birdsong", "Crackling fire"]],
  ["Best things to be called", "Best", "Worst", ["Clever", "Funny", "Kind", "Brave", "Good-looking"]],
  ["Worst ways to wake up", "Worst", "Least bad", ["Loud alarm", "Cold feet", "A cat on your face", "Building work", "Realising you overslept"]],
  ["Best feelings", "Best", "Worst", ["Cold side of the pillow", "Finding money", "Payday", "Cancelled plans you didn’t want", "Taking off tight shoes"]],
  ["Most important things in a home", "Most important", "Least", ["Fast Wi-Fi", "Big kitchen", "Quiet neighbours", "Good shower", "Lots of light"]],
  ["Most annoying weather", "Most annoying", "Least", ["Drizzle", "Strong wind", "Heatwave", "Fog", "Sleet"]],
  ["Best ways to say hello", "Best", "Worst", ["Handshake", "Hug", "Wave", "High five", "Nod"]],
  ["Best things to splurge on", "Best", "Worst", ["Good mattress", "Holidays", "Nice shoes", "Eating out", "Gadgets"]],
  ["Hardest things to give up", "Hardest", "Easiest", ["Coffee", "Sugar", "Social media", "TV", "Takeaways"]],

  // Make believe
  ["Best animals to be for a day", "Best", "Worst", ["Eagle", "Dolphin", "House cat", "Sloth", "Lion"]],
  ["Most useful on a desert island", "Most useful", "Least", ["Knife", "Rope", "Lighter", "Fishing rod", "Tarp"]],
  ["Best fictional places to live", "Best", "Worst", ["A castle", "A treehouse", "A spaceship", "An underwater city", "A cave with Wi-Fi"]],
  ["Scariest things", "Scariest", "Least", ["Spiders", "Heights", "Public speaking", "Clowns", "The dentist"]],
  ["Best ways to travel in the future", "Best", "Worst", ["Teleporter", "Flying car", "Jetpack", "Hoverboard", "Very fast train"]],
  ["Best sidekicks", "Best", "Worst", ["A talking dog", "A robot", "A dragon", "A wizard", "Your mum"]],
  ["Best things to win for a year", "Best", "Worst", ["Free coffee", "Free flights", "Free pizza", "Free cinema", "Free haircuts"]],
  ["Best decades to live in", "Best", "Worst", ["1960s", "1970s", "1980s", "1990s", "2000s"]],
];

export const rankedTopics: RankedTopic[] = rows.map(([title, top, bottom, items], i) => ({ id: `t${i}`, title, top, bottom, items: [...items] }));
