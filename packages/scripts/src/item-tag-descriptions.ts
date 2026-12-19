import {BucketTag, creatureTag} from 'tidy-game';

// cspell:words eyewear uncrewed
export const itemTagDescriptions = {
    [BucketTag.Anomaly]:
        'A physical impossibility or distortion of space or time, such as a wormhole.',
    [BucketTag.Appliance]:
        'A powered household device that performs a chore, such as a toaster or fan.',
    [BucketTag.Armor]: 'Protective battle gear worn on the body or carried as a shield.',
    [BucketTag.Bag]: 'A portable carrier for belongings, including purses, pouches and luggage.',
    [BucketTag.Bath]: 'Equipment or supplies for taking a bath or shower.',
    [BucketTag.Bathtub]: 'A tub big enough for the bather to sit in.',
    [BucketTag.Beauty]: 'Makeup, nail color and tools for applying cosmetics.',
    [BucketTag.Bedding]:
        'Materials used to furnish a sleeping place, including sheets, blankets and bed pillows.',
    [BucketTag.Beverage]: 'A prepared drink, including a serving shown in its cup.',
    [BucketTag.Bird]:
        'An actual bird, including fictional species. Exclude feathers, nests and bird figures.',
    [BucketTag.Bone]: 'An isolated bone, skull or partial set of bones.',
    [BucketTag.Bread]:
        'A loaf, roll or similar baked bread, including plain pretzels and croissants.',
    [BucketTag.Building]: 'A complete architectural structure that people can enter.',
    [BucketTag.Cake]: 'A baked cake, slice of cake or cupcake. Exclude cake pans and pancakes.',
    [BucketTag.Candle]:
        'A light made from wax with a wick. Exclude empty holders and electric lights.',
    [BucketTag.Candy]: 'Confectionery such as hard sweets, chocolate or marshmallows.',
    [BucketTag.Cheese]: 'Cheese itself, whole or portioned. Exclude dishes made with cheese.',
    [BucketTag.City]:
        'Public infrastructure such as a street fixture, transit stop or spaceport installation.',
    [BucketTag.Cleaning]: 'A supply or implement for removing dirt from objects or surfaces.',
    [BucketTag.Clock]:
        'A timepiece showing the time of day, including watches. Exclude duration timers.',
    [BucketTag.Clothing]:
        'A garment or wearable clothing accessory such as a scarf or belt. Shoes and hats have separate tags.',
    [BucketTag.Cookie]: 'An individual sweet biscuit, including a gingerbread cookie.',
    [BucketTag.Cookware]: 'A pot, pan, kettle or baking vessel that holds food during cooking.',
    [BucketTag.Costume]: 'An outfit or prop worn to portray a character or disguise the wearer.',
    [BucketTag.Cushion]: 'A padded support for seating, kneeling or decoration.',
    [BucketTag.Cutlery]:
        'Eating knives, forks and spoons, plus kitchen knives. Exclude specialized serving tools.',
    [BucketTag.Dental]: 'An oral care product, dental aid or dedicated toothbrush holder.',
    [BucketTag.Dessert]: 'A sweet treat eaten as a dessert, including cakes, cookies and candy.',
    [BucketTag.Drinkware]:
        'A vessel for drinking from directly, such as a cup, glass or personal water bottle.',
    [BucketTag.Drone]:
        'An uncrewed flying device that carries out tasks remotely or automatically.',
    [BucketTag.Electronics]:
        'An electronic gadget for computing, communication, sensing or entertainment.',
    [BucketTag.FirstAid]:
        'Supplies for treating minor injuries or checking and relieving symptoms.',
    [BucketTag.Flower]: 'A blossom, bouquet or flowering plant whose blooms are the focus.',
    [BucketTag.Footwear]: 'A shoe, boot, slipper, sandal or skate worn on the foot.',
    [BucketTag.Fruit]: 'Whole or cut culinary fruit, including a serving of fresh fruit.',
    [BucketTag.Furniture]: 'A movable furnishing such as a bed, chair, table, screen or cabinet.',
    [BucketTag.Ghost]: 'A supernatural apparition itself, even when carrying something.',
    [BucketTag.Gift]:
        'A present visibly prepared for giving. Exclude loose wrapping supplies and empty gift bags.',
    [BucketTag.Gingerbread]: 'Edible gingerbread, including structures made from it.',
    [BucketTag.Hair]:
        'A hair care product, styling implement or accessory that holds or styles hair.',
    [BucketTag.Hardware]:
        'A physical fitting, fastener, fixture or mechanical or electrical component.',
    [BucketTag.Headwear]: 'A hat, helmet, hood, crown or other standalone head covering.',
    [BucketTag.Herb]: 'A culinary or medicinal herb shown as a plant, sprig or bunch.',
    [BucketTag.Insect]:
        'An insect itself, including larvae and fictional species. Exclude spiders and other non-insects.',
    [BucketTag.Instrument]:
        'A musical instrument played to produce notes or rhythm. Exclude measuring devices, microphones, cases and playback equipment.',
    [BucketTag.Jewelry]: 'A personal adornment such as a ring, brooch, necklace or bracelet.',
    [BucketTag.Lab]: 'Equipment for preparing, examining or testing samples in a laboratory.',
    [BucketTag.Machine]: 'Powered machinery that performs a mechanical or industrial process.',
    [BucketTag.Mask]: 'A wearable face covering shaped to disguise or shield the face.',
    [BucketTag.Meat]: 'A cut or serving of meat or poultry, including sausages.',
    [BucketTag.Mineral]: 'A rock, crystal or mineral specimen, including meteorites and geodes.',
    [BucketTag.Mushroom]: 'A mushroom or similar visible fruiting body of a fungus.',
    [BucketTag.OfficeDecor]:
        'A desk or office accent such as a globe, decorative paperweight or framed photo.',
    [BucketTag.Ornament]: 'A small decoration intended to hang on a holiday tree.',
    [BucketTag.Pasta]: 'Italian-style pasta shapes or a dish primarily of pasta.',
    [BucketTag.Pillow]:
        'A padded pillow for the head, body or bed, including decorative throw pillows.',
    [BucketTag.Planet]:
        'A celestial body or astronomical formation, including moons, stars and galaxies.',
    [BucketTag.Plant]:
        'A plant or recognizable piece of vegetation, including leaves, stems and flowers.',
    [BucketTag.Plush]: 'A soft stuffed toy, whatever it depicts.',
    [BucketTag.Potion]: 'A magical liquid preparation such as an elixir or antidote.',
    [BucketTag.Potted]:
        'A plant visibly growing in a container. Exclude empty planters and cut flowers in vases.',
    [BucketTag.Probe]: 'An uncrewed exploration device sent to survey an environment.',
    [BucketTag.Pumpkin]: 'A pumpkin itself, including a carved or decorated pumpkin.',
    [BucketTag.Rescue]:
        'Emergency equipment for survival, evacuation or recovering someone in danger.',
    [BucketTag.Robot]:
        'A complete mechanical character or autonomous worker. Detached modules are robot parts.',
    [BucketTag.Satellite]:
        'An artificial installation that operates in orbit, including space stations.',
    [BucketTag.Seafood]: 'Fish or shellfish presented as food, including prepared portions.',
    [BucketTag.Seed]: 'Plant seeds or nuts, including seed pods and nuts in their husks.',
    [BucketTag.ShipPart]:
        'A component of a spacecraft, such as an engine, hatch or docking fixture.',
    [BucketTag.Skeleton]:
        'An articulated skeletal figure with a recognizable body. Exclude loose bones and skull motifs.',
    [BucketTag.Soap]: 'Bar or liquid soap for washing. Exclude empty dishes and holders.',
    [BucketTag.Souvenir]: 'A keepsake commemorating a destination, visit or mission.',
    [BucketTag.SpaceFood]: 'A fictional space-themed food or astronaut ration.',
    [BucketTag.Spaceship]: 'A complete craft made for space travel.',
    [BucketTag.Specimen]:
        'A natural sample collected for examination, such as a fossil or preserved alien tissue.',
    [BucketTag.Sports]: 'Gear used to play a sport or exercise.',
    [BucketTag.Stationery]: 'Supplies for writing, drawing, mailing or organizing papers.',
    [BucketTag.Tableware]: 'Dishes and serving vessels used to present food or pour drinks.',
    [BucketTag.Tool]: 'A work implement for tasks such as building, repairing or gardening.',
    [BucketTag.Towel]: 'Absorbent bath linen, including washcloths, bath mitts and bath mats.',
    [BucketTag.Toy]:
        'An object made for play or pretend, including toy replicas and stuffed animals.',
    [BucketTag.Treasure]: 'A valuable collectible, jewel, precious artifact or treasure chest.',
    [BucketTag.Utensil]: 'A manual kitchen implement for preparing, serving or eating food.',
    [BucketTag.Vegetable]: 'A culinary vegetable, including tomatoes and squash, whole or cut.',
    [BucketTag.Vehicle]:
        'A working means of transport for passengers or cargo. Exclude toy replicas.',
    [BucketTag.Wand]: 'A magical implement wielded to cast spells, including staffs and scepters.',

    [creatureTag]:
        'A living animal or creature collected separately from the tidy items. Exclude toys, statues and robots.',

    accessory: 'A personal accessory carried or worn to complement an outfit.',
    'animal-care': 'Supplies for feeding, housing or caring for animals.',
    art: 'Fine art materials, equipment or original drawings.',
    award: 'A prize or honor such as a medal, trophy or ribbon.',
    baby: 'Supplies for caring for an infant.',
    'bird-care': 'A structure for wild birds to feed, bathe or nest in.',
    book: 'A bound or collected work for reading or viewing, including photo albums.',
    butter: 'Butter itself, in any shape or portion.',
    calendar: 'A display of dates or days.',
    character: 'A fantasy person or personified object depicted as a character.',
    coffin: 'A burial case, including a sarcophagus.',
    craft: 'A handmade craft project or supplies for making one.',
    cybernetics: 'A mechanical or electronic body augmentation.',
    decor: 'A decorative object for a room, garden or celebration.',
    egg: 'An animal egg, whole or served as food.',
    eyewear: 'Glasses, goggles or lenses worn over the eyes.',
    feather: 'A loose feather or tuft of down.',
    figurine: 'A small display figure representing a person or animal.',
    food: 'An edible snack, condiment or food product without a more specific category.',
    fragrance: 'A product for scenting the body or a space.',
    fuel: 'Material supplied to power a fire or engine.',
    game: 'A structured game, puzzle or playing piece.',
    gardening: 'A supply for supporting, growing or tending plants.',
    grooming: 'Personal care supplies for skin, shaving or nails.',
    hygiene: 'Disposable tissues or paper for personal hygiene.',
    ice: 'Ice or snow, including objects sculpted from it.',
    ingredient: 'A food preparation ingredient such as oil or sugar.',
    laundry: 'Equipment for washing, drying or pressing clothes.',
    lighting: 'A lamp, lantern or accessory for providing light.',
    magic: 'A supernatural substance or object with magical powers.',
    map: 'A chart of locations on land, at sea or in the sky.',
    meal: 'A prepared dish or combination of foods served as a meal.',
    measuring:
        'A device for quantifying a physical property such as mass, temperature or direction.',
    media: 'A physical recording or data carrier such as a disc or tape.',
    metal: 'Raw metal stock for fabrication.',
    model: 'A scale replica for display or instruction.',
    'music-gear':
        'Equipment for playing, practicing or reproducing music apart from the instrument itself.',
    nest: 'A nest built by an animal.',
    optics: 'An optical device for magnifying or viewing objects.',
    photography: 'Equipment or materials for capturing and developing images.',
    planter: 'An empty container designed for growing plants.',
    protection: 'Equipment that shields a person from a physical hazard.',
    ride: 'An amusement ride at a fair or park.',
    'robot-part': 'A detached robot component or attachment.',
    rug: 'A floor covering such as a carpet, runner or doormat.',
    sewing: 'Materials or equipment for stitching, knitting or working with fabric.',
    shell: 'A natural outer shell, including seashells and eggshells.',
    'sleep-mask': 'An eye covering worn to block light while sleeping.',
    spice: 'An aromatic seasoning such as cinnamon or saffron.',
    spiderweb: 'A web spun by a spider.',
    storage: 'A container, holder or organizer for keeping items together.',
    tack: 'Gear for riding, harnessing or handling an animal.',
    tent: 'A portable fabric shelter.',
    textile: 'Household fabric goods such as napkins and picnic blankets.',
    timer: 'A device that tracks an interval, including an hourglass.',
    wax: 'Wax supplied as a raw material.',
    wood: 'A loose piece of natural wood.',
    wrapping: 'Material for wrapping or sealing packages or food.',
} satisfies Record<BucketTag | typeof creatureTag, string> & Record<string, string>;
