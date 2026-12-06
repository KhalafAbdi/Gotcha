/** A scale: what the left end means, what the right end means. */
export type Scale = [string, string];

const scales = `
Cold | Hot
Useless | Useful
Underrated | Overrated
Boring | Exciting
Cheap | Expensive
Easy to spell | Hard to spell
Bad pizza topping | Good pizza topping
Tiny | Huge
Quiet | Loud
Soft | Hard
Healthy | Unhealthy
Smells bad | Smells good
Unknown | Famous
Old-fashioned | Modern
Safe | Dangerous
Sad song | Happy song
Bad habit | Good habit
Normal pet | Weird pet
Easy job | Hard job
Fake | Real
Forgettable | Unforgettable
For kids | For adults
Bad film | Great film
Rough | Smooth
Ugly | Beautiful
Slow | Fast
Weak | Strong
Rare | Common
Light | Heavy
Mild | Spicy
Dry | Wet
Calm | Chaotic
Bad gift | Good gift
Short-lived | Lasts forever
Hated | Loved
Villain | Hero
Lazy | Hard-working
Simple | Complicated
Cheap date | Fancy date
Bad first date idea | Good first date idea
Easy to draw | Hard to draw
Unpopular opinion | Popular opinion
Indoor | Outdoor
Breakfast food | Dinner food
Tastes awful | Tastes amazing
Normal superpower | Amazing superpower
Introvert | Extrovert
Mainstream | Niche
Sweet | Salty
Pointless invention | Life-changing invention
Bad smell in an office | Fine smell in an office
Morning person thing | Night owl thing
Not scary | Terrifying
Polite | Rude
Unhelpful | Helpful
Overpaid | Underpaid
Cheap to own | Costs a fortune to own
Childish | Grown-up
Tidy | Messy
Bad advice | Good advice
Low-tech | High-tech
Hard to sleep through | Easy to sleep through
Not a sport | Definitely a sport
Worst season | Best season
Bad at parties | Great at parties
Feels short | Feels long
Hard to find | Easy to find
Normal | Strange
Clean | Dirty
Tastes like nothing | Strong taste
Silly | Serious
Square | Round
Ordinary | Magical
Low effort | High effort
Easy to learn | Hard to learn
Unhealthy snack | Healthy snack
Rural | Urban
Bad name for a dog | Good name for a dog
Bad name for a boat | Good name for a boat
Cozy | Uncomfortable
Old | New
Small talk topic | Deep talk topic
Dull colour | Bright colour
Ancient history | Recent history
Hard to cook | Easy to cook
Overcooked | Raw
Bad holiday spot | Dream holiday spot
Bad meeting | Good meeting
Least romantic | Most romantic
Normal fear | Odd fear
Useless in a crisis | Useful in a crisis
Gross | Delicious
Unfair | Fair
Fragile | Indestructible
Nobody wants it | Everybody wants it
Harmless animal | Deadly animal
Smart | Dumb
Cheap thrill | Life goal
Bad karaoke song | Great karaoke song
Uncool | Cool
Weird to say at work | Fine to say at work
Waste of money | Worth every penny
Quick fix | Long-term fix
Never on time | Always on time
Hard to pronounce | Easy to pronounce
Ugly building | Beautiful building
Low risk | High risk
Fiction | Fact
Crunchy | Mushy
Ignored | Watched closely
Short | Tall
Loose | Tight
Dark | Bright
Bad superhero name | Good superhero name
Real word | Made-up word
Bad in winter | Good in winter
Easy to keep alive | Hard to keep alive
Bad to eat at your desk | Fine to eat at your desk
Unreliable | Reliable
Wouldn’t wear it | Would wear it daily
Worst chore | Best chore
Bad thing to forget | Fine thing to forget
Unnecessary | Essential
Cheap restaurant | Fancy restaurant
Overhyped | Lives up to the hype
Lonely | Social
Fluffy | Spiky
Least nerdy | Most nerdy
Peaceful | Stressful
Bad opener for a speech | Great opener for a speech
Normal thing to collect | Weird thing to collect
Basic skill | Expert skill
Easy to cheat at | Hard to cheat at
`;

function parse(block: string): Scale[] {
  return block
    .trim()
    .split("\n")
    .map((line) => line.split("|").map((s) => s.trim()))
    .filter((parts): parts is Scale => parts.length === 2 && !!parts[0] && !!parts[1]);
}

export const dialScales: Scale[] = parse(scales);
