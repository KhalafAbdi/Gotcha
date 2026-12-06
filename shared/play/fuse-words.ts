// Fuse’s words, written for Gotcha. Base forms only: fuse-dictionary.ts adds plurals, -ing, -ed and the like.
// Nouns take plurals; verbs take -s, -ing and -ed (irregular verbs no -ed: their past forms are in `other`);
// adjectives take -er, -est and -ly when short.

export const nouns = `
able accident account act action activity actor address adult advance advantage adventure advice affair afternoon age
agency agent agreement air airline airport alarm album alley alligator amount anchor angel anger angle animal ankle
answer ant antenna apartment app apple apricot apron arch area arena argument arm armchair army arrow art article artist
ash attack attempt attention attic audience aunt author autumn avenue award axe baby back backpack bacon badge bag bakery
balance balcony ball balloon banana band bandage bank banner bar barbecue barn barrel base basement basket bat bath
bathroom bathtub battery battle bay beach beak beam bean bear beard beast beat bed bedroom bee beef beer beetle bell belt
bench berry bicycle bike bill bin bird birthday biscuit bit blade blanket blender block blood blossom blouse board boat
body bolt bomb bone bonus book boot border boss bottle bottom boulder bow bowl box boxer boy bracelet brain branch brand
bread break breakfast breath brick bride bridge broom brother brush bubble bucket budget buffalo bug building bulb bull
bullet bun bunch bundle burger bus bush business butter butterfly button cabbage cabin cabinet cable cactus cafe cage cake
calendar calf call camel camera camp campfire can canal candle candy cannon canoe canyon cap capital captain car card
cardboard care career carpet carrot cart cartoon case cash castle cat catalog cattle cave ceiling celebration cell cellar
cent center century cereal chain chair chalk challenge champion chance change channel chapter character charge charm chart
chase cheek cheese chef cherry chess chest chicken chief chimney chin chip chocolate choice chorus church cinema circle
circus citizen city claim clam class classroom claw clay cleaner cliff climate clinic clock closet cloth cloud clown club
clue coach coal coast coat cobra code coffee coin collar college colony color column comb comedy comet comfort comic
command comment committee company compass competition computer concert condition cone contest continent contract control
conversation cook cookie copper copy coral cord corn corner corridor costume cottage cotton couch cough council count
counter country couple courage course court cousin cover cow cowboy crab crack cracker craft crane crash crayon cream
creature credit crew cricket crime crocodile crop cross crow crowd crown crumb crystal cub cucumber cup cupboard cupcake
curtain curve cushion customer cycle dad daisy dam damage dance dancer danger darkness dart date daughter dawn day deal
death debt decade decision deck deer degree delivery dentist desert design desk dessert detail detective device diamond
diary dice dictionary diet difference dinner dinosaur direction dirt disaster disco discount discovery dish distance
diver doctor dog doll dollar dolphin dome donkey door dot dough dragon drain drama drawer drawing dream dress drill drink
driver drop drum duck dust duty eagle ear earth earthquake east echo edge editor education effect egg elbow election
electricity elephant elevator email emergency emotion empire end enemy energy engine engineer entrance envelope error
escape evening event evidence example exam exercise exit experience expert eye face fact factory fair fairy faith family
fan farm farmer fashion father fault favor fear feast feather feeling fence festival fever field fight figure file film
finger fire fireplace fish fist flag flame flash flavor flight flood floor flour flower flute fly foam fog folder food
fool football force forest fork form fortune fountain fox frame freedom freezer friend friendship frog front frost fruit
fuel fun funeral fur furniture future galaxy game gang gap garage garden garlic gas gate gear gem general ghost giant
gift giraffe girl glass glove glue goal goat gold golf goose gorilla government grade grain grandfather grandmother grape
grass grave gravity grill grocery ground group guard guess guest guide guitar gum gun guy habit hair haircut half hall
hallway ham hamburger hammer hamster hand handle harbor hat head headline health heart heat hedge heel height helicopter
hello helmet help hero hill hint hip history hobby hockey hole holiday home honey hood hook hope horn horse hospital host
hotel hour house hug human humor hunger hunter hurricane husband hut ice idea image inch income industry information ink
insect inside instrument interest internet interview invention iron island issue item jacket jail jam jar jaw jazz jeans
jelly jet jewel job joke journey judge juice jump jungle junk jury kangaroo kettle key keyboard kick kid kidney king
kingdom kiss kit kitchen kite kitten knee knight knot koala label lab ladder lady lake lamb lamp land lane language
laptop laugh laundry law lawn lawyer layer leader leaf lecture leg lemon lemonade lesson letter lettuce level library
license lid lie life light lightning lily limit line lion lip liquid list liver lizard load loan lobster lock locker log
lollipop look loss lot lounge love luck lunch lung machine magazine magic magician magnet maid mail mailbox mall mammal
manager mango map marble march mark market marriage mask match material math matter mattress meal meaning meat medal
medicine meeting melon member memory menu mess message metal meter method microphone middle midnight mile milk mind mine
minute mirror mission mistake mitten mix model mom moment money monkey monster month mood moon morning mosquito moth
mother motor motorcycle mountain mouth movie mud mug muscle museum mushroom music musician nail name napkin nation nature
neck necklace needle neighbor nephew nerve nest net network news newspaper night noise noodle noon north nose note notebook
novel number nurse nut oak ocean octopus offer office officer oil onion opinion orange orchestra order organ outfit outside
oven owl owner pace pack package page pain paint painter painting pair palace palm pan pancake panda panel pants paper
parade parcel parent park parking parrot part partner party passenger passport password past pasta path patient pattern
pause paw peace peach peak peanut pear pearl pebble pedal pen pencil penguin people pepper period person pet phone photo
piano picnic picture pie piece pig pigeon pile pill pillow pilot pin pine pineapple pipe pirate pitch pizza place plan
plane planet plant plastic plate platform player playground pleasure plot plug plum pocket poem poet point poison pole
police pond pony pool population porch pork port portrait position post postcard poster pot potato pound powder power
practice present president price prince princess principal print prison prize problem process product program project
promise proof property protest pub pudding pump pumpkin punch pupil puppet puppy purse puzzle pyramid quarter queen
question queue quilt quiz rabbit race racket radio rail railway rain rainbow raincoat range rat rate reason receipt
recipe record rectangle reward rhythm rice ride ring river road robot rock rocket role roll roof room rooster root rope
rose route row rubber rug rule ruler rumor runner sack saddle safety sail sailor salad salary sale salmon salt sand
sandwich sauce saucepan sausage scale scarf scene school science scientist scissors score screen screw sea seal season
seat second secret secretary seed sense sentence series servant service session shade shadow shampoo shape shark sheet
shelf shell shelter shield shift ship shirt shock shoe shop shopping shore shoulder shovel show shower sign signal silence
silk silver singer sink sister size skate skeleton sketch ski skill skin skirt skull sky slice slide slipper slope smell
smile smoke snack snail snake sneaker snow snowman soap soccer sock sofa soil soldier son song sound soup south space
spade speaker speech speed spell spider spinach spirit sponge spoon sport spot spring square squirrel stadium staff stage
stair stamp star start station statue steak steam steel step stick sticker stomach stone stool store storm story stove
strawberry stream street strength string student studio style subject submarine subway sugar suit suitcase summer sun
sunset supermarket supper surface surgeon surprise swan sweater sweet swimmer swing switch sword symbol system table
tablet tail tailor talent tank tap tape target task taste tax taxi tea teacher team tear teddy telephone telescope
television temperature temple tennis tent term test text theater thing thought thread throat throne thumb thunder ticket
tide tie tiger timber time tip tire title toast toe toilet tomato tongue tool toothbrush top topic torch tornado tortoise
total touch tour tourist towel tower town toy track tractor trade traffic trail train trap trash tray treasure tree
trick trip trouble truck trumpet trunk truth tube tuna tunnel turkey turn turtle twin umbrella uncle uniform universe
university vacation valley value van vase vegetable vehicle vest video view village violin visit visitor voice volcano
volume vote wagon waist waiter wall wallet war wardrobe warning wash watch water waterfall wave way weapon weather wedding
week weekend weight whale wheat wheel whistle wind window wing winner winter wire witch wizard wolf wonder wood word work
worker world worm wrist writer yard year yogurt zebra zero zone zoo
anything everything nothing something somebody nobody everybody anybody
`;

export const verbs = `
accept add admire admit agree allow announce answer appear apply argue arrange arrive ask attach attack avoid bake
balance bark bathe beg behave believe belong blink boil borrow bounce bow brush bump burn call camp care carry cause
celebrate change charge chase cheat check cheer chew chop clap clean clear climb close coach collect comb complain
complete confess connect consider contain continue cook copy correct cough count cover crash crawl cross cry cure
dance decide decorate delay deliver depend describe deserve destroy develop disagree disappear discover dislike divide
doubt drag dream dress drown dry earn educate employ end enjoy enter escape examine excite excuse exercise exist expect
explain explode fail fasten fax fetch file fill film fix flash float flood flow fold follow force form frighten fry
gather gaze glow glue grab grate greet grin grip groan guarantee guard guess guide hammer hand handle happen harm hate
heat help hook hop hope hover hug hum hunt hurry identify ignore imagine impress improve include increase inform inject
injure intend interest interrupt introduce invent invite itch jail jam jog join joke judge juggle jump kick kill kiss
kneel knit knock knot label land last laugh launch learn level license lick lift like list listen live load lock long
look love manage march mark marry match matter measure melt memorize mend milk miss mix moan move mug multiply murder
nail name need nest nod note notice number obey object observe obtain occur offer open order own pack paddle paint park
part pass paste pat pause peck pedal peel peep perform permit phone pick pinch place plan plant play please plug point
poke polish pop possess post pour practise pray preach prefer prepare present preserve press pretend prevent print
produce program promise protect provide pull pump punch puncture punish push question queue race radiate rain raise
reach realize receive recognize record reduce reflect refuse regret reign reject rejoice relax release rely remain
remember remind remove repair repeat replace reply report request rescue retire return rhyme rinse risk rob rock roll
rot rub ruin rule rush sack sail satisfy save saw scare scatter scold scorch scrape scratch scream screw scribble scrub
seal search separate serve settle shade share shave shelter shiver shock shop shrug sigh sign signal sin sip ski skip
slap slip slow smash smell smile smoke snatch sneeze sniff snore snow soak solve soothe sound spare spark sparkle spell
spill spoil spot spray sprout squash squeak squeal squeeze stain stamp stare start stay steer step stir stop store
strap stretch strip stroke stuff subtract succeed suck suffer suggest suit supply support suppose surprise surround
suspect suspend switch talk tame tap taste tease telephone tempt terrify test thank thaw tick tickle tie time tip tire
touch tour tow trace trade train transport trap travel treat tremble trick trip trot trouble trust try tug tumble turn
twist type undress unfasten unite unlock unpack untidy use vanish visit wail wait walk wander want warm warn wash waste
watch water wave weigh welcome whine whip whirl whisper whistle wink wipe wish wobble wonder work worry wrap wreck
wrestle yawn yell zip zoom drop shout jump stop chat grab hug plan rob skip slam snap tap trim wrap beg nod
`;

export const irregularVerbs = `
be become begin bend bet bite bleed blow break bring build burst buy catch choose come cost creep cut deal dig dive do
draw drink drive eat fall feed feel fight find flee fling fly forbid forget forgive freeze get give go grind grow hang
have hear hide hit hold hurt keep know lay lead leave lend let lie light lose make mean meet pay put quit read ride ring
rise run say see seek sell send set sew shake shine shoot show shrink shut sing sink sit sleep slide sling speak spend
spin spit split spread spring stand steal stick sting stink strike swear sweep swim swing take teach tear tell think
throw understand wake wear weep win wind write
`;

export const adjectives = `
able angry awful bad bald big bitter black bland blank blind blue bold bored brave brief bright brisk broad brown busy
calm cheap clean clear clever close cold cool crazy crisp cruel curly cute damp dark dead dear deep dirty dizzy dry dull
dusty early easy empty fair false fancy fast fat few fierce fine firm fit flat fluffy foggy fond free fresh friendly
full funny fuzzy gentle giant glad good grand great green grey grumpy guilty hairy handy happy hard harsh healthy heavy
high hollow honest hot huge humble hungry icy ill jolly juicy kind large late lazy light likely little lively lonely
long loose loud lovely low lucky mad mean messy mild modern moist narrow nasty near neat new nice noisy odd old orange
pale perfect pink plain polite poor pretty proud pure purple quick quiet rapid rare raw ready real red rich right rough
round rude sad safe salty same scary sharp shiny short shy sick silly simple slim slow small smart smooth soft solid
sore sour spicy steep sticky stiff still strange strict strong stupid sunny super sure sweet swift tall tame tasty thick
thin thirsty tidy tight tiny tired tough true ugly vast warm weak wealthy weird wet white whole wide wild windy wise
witty wooden yellow young yummy
`;

export const other = `
about above across after again against ago ahead alive all almost alone along already also although always among and
another any anyway apart around away awake backward because before behind below beneath beside besides between beyond
both but by down during each either else elsewhere enough even ever every except far forward from goodbye hence her here
hers herself him himself his how however inside into its itself just later less maybe more most much myself near
neither never next none nor not now off often once only onto other others otherwise our ours ourselves out outside over
perhaps please quite rather really since so some sometimes soon still such than that the their theirs them themselves
then there these they this those though through thus together too toward towards under unless until upon very was were
what whatever when whenever where wherever whether which while who whoever whole whom whose why will with within without
would yes yesterday yet you your yours yourself today tomorrow tonight hello thanks okay sorry
man men woman women child children foot feet tooth teeth mouse mice person sheep fish goose geese ox oxen knife knives
wife wives life lives leaf leaves wolf wolves loaf loaves half halves shelf shelves thief thieves calf calves
was were been being became began bent bitten bled blew blown broke broken brought built burst bought caught chose chosen
came cost crept cut dealt dug dived dove did done drew drawn drank drunk drove driven ate eaten fell fallen fed felt fought
found fled flung flew flown forbade forbidden forgot forgotten forgave forgiven froze frozen got gotten gave given went
gone ground grew grown hung had heard hid hidden hit held hurt kept knew known laid led left lent let lay lain lit lost
made meant met paid put quit read rode ridden rang rung rose risen ran said saw seen sought sold sent set sewn shook
shaken shone shot showed shown shrank shrunk shut sang sung sank sunk sat slept slid slung spoke spoken spent spun spat
split spread sprang sprung stood stole stolen stuck stung stank stunk struck swore sworn swept swam swum swung took taken
taught tore torn told thought threw thrown understood woke woken wore worn wept won wound wrote written
better best worse worst more most less least further farther elder eldest
alright anymore anyhow birthday breakfast cupboard downstairs upstairs everywhere somewhere nowhere anywhere indoors
outdoors overnight halfway meanwhile nevertheless nonetheless whereas whenever wherever whichever whoever
`;
