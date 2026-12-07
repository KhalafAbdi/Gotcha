/**
 * Odd one question pairs: two questions whose answers could pass for each other. Either one can be the main question
 * in a round; the odd one gets the other. `n`: both answered with a number. `p`: personal (age, family, home), left
 * out of the work-friendly pack.
 */
export interface OddPair {
  id: string;
  a: string;
  b: string;
  number?: boolean;
  personal?: boolean;
}

const q = (a: string, b: string, flags: { n?: boolean; p?: boolean } = {}): Omit<OddPair, "id"> => ({ a, b, number: flags.n, personal: flags.p });

const list: Omit<OddPair, "id">[] = [
  // Numbers
  q("How many hours do you sleep a night?", "How many hours a day are you on your phone?", { n: true }),
  q("How many cups of coffee or tea do you drink a day?", "How many times a day do you check the weather?", { n: true }),
  q("How many pairs of shoes do you own?", "How many coats and jackets do you own?", { n: true }),
  q("How many countries have you been to?", "How many languages can you say hello in?", { n: true }),
  q("How many minutes is your commute?", "How many minutes do you take for lunch?", { n: true }),
  q("How many apps are on your phone’s home screen?", "How many tabs do you have open right now?", { n: true }),
  q("How many books did you read last year?", "How many times did you go to the cinema last year?", { n: true }),
  q("How many hours a week do you exercise?", "How many hours a week do you spend cooking?", { n: true }),
  q("How many plants do you own?", "How many mugs do you own?", { n: true }),
  q("How many alarms do you set in the morning?", "How many times do you hit snooze?", { n: true }),
  q("How many hours of TV do you watch a week?", "How many hours a week do you spend in meetings?", { n: true }),
  q("How many keys are on your keyring?", "How many cards are in your wallet?", { n: true }),
  q("How long can you hold your breath, in seconds?", "How long can you stand on one leg, in seconds?", { n: true }),
  q("What’s the most you’d pay for a concert ticket?", "What’s the most you’d pay for a pair of trainers?", { n: true }),
  q("How many push-ups can you do in a row?", "How many pancakes could you eat in one go?", { n: true }),
  q("How many phone numbers do you know by heart?", "How many passwords do you know by heart?", { n: true }),
  q("How many minutes do you spend in the shower?", "How many minutes does it take you to get ready in the morning?", { n: true }),
  q("How many people would you invite to your dream dinner party?", "How many people were in your class at school?", { n: true }),
  q("How many unread emails do you have?", "How many photos did you take last month?", { n: true }),
  q("How many times a year do you get a haircut?", "How many times a year do you go to a restaurant?", { n: true }),
  q("How many hours could you go without checking your phone?", "How many hours could you go without eating?", { n: true }),
  q("How many songs could you sing all the words to?", "How many film quotes could you recite?", { n: true }),
  q("How many cushions are on your sofa?", "How many towels do you own?", { n: true, p: true }),
  q("How old were you when you first flew on a plane?", "How old were you at your first concert?", { n: true, p: true }),
  q("How old were you when you got your first job?", "How old were you when you learned to drive?", { n: true, p: true }),
  q("How many times have you moved home?", "How many jobs have you had?", { n: true, p: true }),
  q("How many siblings do you have?", "How many cousins do you keep in touch with?", { n: true, p: true }),
  q("What’s the coldest temperature you’ve been out in?", "What temperature do you set the heating to?", { n: true }),
  // Places
  q("Where would you go on your dream holiday?", "Where would you never want to live?"),
  q("What’s the best city you’ve visited?", "Which city would you like to visit next?"),
  q("What’s the best place for a first date?", "What’s the best place to take a nap?"),
  q("Which room in a home is the best?", "Which room do you clean the least?", { p: true }),
  q("Where would you hide a treasure?", "Where do you lose things most?"),
  // Food and drink
  q("What’s the best pizza topping?", "What topping should never go on a pizza?"),
  q("What’s the best food at a festival?", "What’s the worst food to eat on a first date?"),
  q("What’s your favourite fruit?", "What fruit is overrated?"),
  q("What do you cook when you can’t be bothered?", "What did you have for lunch yesterday?"),
  q("What’s the best cake flavour?", "What’s the best ice cream flavour?"),
  q("What’s the best snack for a long drive?", "What’s the best snack to keep in your desk?"),
  q("What’s your go-to drink at a party?", "What drink do you order to look fancy?"),
  q("What’s the best vegetable?", "What vegetable did you hate as a kid?"),
  q("What’s the best sandwich filling?", "What’s the strangest sandwich filling you’d try?"),
  q("What’s the best breakfast?", "What’s the best food after a long night out?"),
  q("What’s the best thing to put on toast?", "What’s the best thing to dip chips in?"),
  q("What would you take to a picnic?", "What would you pack for a camping trip?"),
  q("What would your last meal be?", "What’s the most you’ve ever eaten in one sitting?"),
  // Things
  q("What animal would you like as a pet?", "What animal are you scared of?"),
  q("What superpower would you want?", "What superpower would be the most useless?"),
  q("What’s your favourite smell?", "What smell reminds you of school?"),
  q("What’s the best board game?", "What game do you always lose at?"),
  q("What’s the best film you’ve seen?", "What film did you fall asleep in?"),
  q("What would you name a boat?", "What would you name a goldfish?"),
  q("What’s a good name for a dog?", "What’s a good name for a band?"),
  q("What colour would you paint your front door?", "What colour is your dream car?"),
  q("What would you bring to a desert island?", "What’s the first thing you’d grab in a fire?"),
  q("What’s the most useful kitchen gadget?", "What kitchen gadget do you never use?"),
  q("What’s the best invention ever?", "What invention could the world do without?"),
  q("Which app do you open first in the morning?", "Which app would you delete first?"),
  q("What’s the best gift you’ve been given?", "What’s the worst gift you’ve been given?"),
  q("What’s the best word in English?", "What word do you always spell wrong?"),
  // Doing things
  q("What’s your go-to karaoke song?", "What song could you never hear again?"),
  q("What song always gets you dancing?", "What song do you sing in the shower?"),
  q("What sport do you like to watch?", "What sport would you be worst at?"),
  q("What hobby would you like to pick up?", "What hobby did you give up?"),
  q("What job did you want as a kid?", "What job would you be terrible at?"),
  q("What do you do to relax after work?", "What do you do when you can’t sleep?"),
  q("What’s your favourite thing to do on a Sunday?", "What do you do on a long flight?"),
  q("What’s the best way to spend a snow day?", "What’s the best way to spend a sick day?"),
  q("Which famous person would you have dinner with?", "Which famous person would you swap lives with for a day?"),
  q("Which actor would play you in a film?", "Which actor would you trust to look after your plants?"),
  q("Which day of the week is the best?", "Which day of the week feels the longest?"),
  q("What’s your favourite season?", "In which season do you get the most done?"),
  q("What time do you wake up at the weekend?", "What time do you have dinner?"),
  q("What would you buy with a surprise 1,000?", "What’s the last thing you treated yourself to?"),
];

export const oddPairs: OddPair[] = list.map((x, i) => ({ id: `o${i}`, ...x }));
