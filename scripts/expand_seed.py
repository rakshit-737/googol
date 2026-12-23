#!/usr/bin/env python3
"""
Expands data/seed/googol_seed.json additively using live Wikipedia categories
and Wikidata REST APIs — preserving ALL existing 6 packs & 45 prompt IDs intact.

Usage:
  python3 scripts/expand_seed.py
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

USER_AGENT = "GoogolTriviaSeedExpander/1.0 (https://github.com/rakshit-737/googol)"
WIKI_API = "https://en.wikipedia.org/w/api.php"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED_FILE = os.path.join(ROOT, "data", "seed", "googol_seed.json")

BAD_TITLE_RE = re.compile(
    r"^(List of|Lists of|Index of|Outline of|History of|Timeline of|Glossary of|"
    r"Comparison of|Types of|Bibliography of|Portal:|Category:|Template:|Wikipedia:|"
    r"Help:|File:|Draft:|Module:|Book:|MediaWiki:|Talk:|User:|Special:|\d{3,4}\s|"
    r"Category )",
    re.IGNORECASE,
)

BAD_DESC_RE = re.compile(
    r"(wikimedia disambiguation|wikipedia list article|wikimedia list|wikimedia category|"
    r"wikimedia template|disambiguation page|set index article|list of |redirect|overview of)",
    re.IGNORECASE,
)

NEW_PACKS: list[dict[str, Any]] = [
    {
        "id": "pack-history",
        "slug": "history-empires",
        "title": "History & Empires",
        "description": "Ancient civilizations, empires, treaties, inventors, explorers, philosophers, and landmarks that shaped Earth.",
        "icon": "landmark",
        "scope": "global",
        "regionCode": None,
        "isDailyEligible": True,
        "sortOrder": 7,
    },
    {
        "id": "pack-tech",
        "slug": "tech-engineering",
        "title": "Tech & Engineering",
        "description": "Operating systems, browsers, databases, algorithms, aircraft, spacecraft, bridges, and computing icons.",
        "icon": "cpu",
        "scope": "global",
        "regionCode": None,
        "isDailyEligible": True,
        "sortOrder": 8,
    },
    {
        "id": "pack-sports",
        "slug": "sports-athletics",
        "title": "Sports & Athletics",
        "description": "Olympic disciplines, winter & water sports, racquet sports, iconic clubs, stadiums, and racing circuits.",
        "icon": "trophy",
        "scope": "global",
        "regionCode": None,
        "isDailyEligible": True,
        "sortOrder": 9,
    },
    {
        "id": "pack-screen",
        "slug": "film-lit-pop",
        "title": "Film, Lit & Pop",
        "description": "Mythic creatures, literary genres, Shakespeare works, animation studios, tabletop RPGs, and video games.",
        "icon": "film",
        "scope": "global",
        "regionCode": None,
        "isDailyEligible": True,
        "sortOrder": 10,
    },
    {
        "id": "pack-everyday",
        "slug": "craft-design",
        "title": "Craft & Design",
        "description": "Colors & pigments, typefaces, architectural styles, knots, hand tools, fabrics, and classic hats.",
        "icon": "palette",
        "scope": "global",
        "regionCode": None,
        "isDailyEligible": True,
        "sortOrder": 11,
    },
    {
        "id": "pack-europe",
        "slug": "europe-deep-dive",
        "title": "Europe Deep Dive",
        "description": "Opt-in regional pack spanning European languages, castles, cheeses, dishes, regions, and alpine peaks.",
        "icon": "map",
        "scope": "regional",
        "regionCode": "EU",
        "isDailyEligible": False,
        "sortOrder": 12,
    },
    {
        "id": "pack-americas",
        "slug": "americas-caribbean",
        "title": "Americas & Caribbean",
        "description": "Opt-in regional pack across national parks, Latin American foods, US states, Caribbean islands, and wildlife.",
        "icon": "mountain",
        "scope": "regional",
        "regionCode": "AM",
        "isDailyEligible": False,
        "sortOrder": 13,
    },
    {
        "id": "pack-africa-oceania",
        "slug": "africa-mena-oceania",
        "title": "Africa, MENA & Oceania",
        "description": "Opt-in regional pack celebrating African & MENA cuisine, wildlife, Polynesian islands, and Australian icons.",
        "icon": "flame",
        "scope": "regional",
        "regionCode": "AF",
        "isDailyEligible": False,
        "sortOrder": 14,
    },
]

# Each prompt pulls real Wikipedia pages from curated `titles` + live `categories` (up to `max_items`).
NEW_PROMPTS: list[dict[str, Any]] = [
    # --- Pack: World Geography (expansions) ---
    {
        "id": "p-world-lakes",
        "packId": "pack-world",
        "slug": "world-lakes",
        "promptText": "Name a natural lake on Earth",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Natural freshwater or saltwater lakes worldwide",
            "granularity": "Lake name ('Lake' optional)",
            "scope": "Global",
            "exclusions": "No oceans, rivers, or purely fictional lakes",
            "examples": ["Lake Baikal", "Lake Titicaca", "Lake Natron"],
        },
        "categories": ["Largest lakes", "Lakes of Africa", "Lakes of Asia", "Lakes of Europe", "Lakes of North America", "Lakes of South America"],
        "titles": ["Lake Baikal", "Caspian Sea", "Lake Superior", "Lake Victoria", "Lake Tanganyika", "Lake Titicaca", "Lake Como", "Lake Garda", "Dead Sea", "Lake Malawi", "Lake Huron", "Lake Michigan", "Great Bear Lake", "Great Slave Lake", "Lake Balkhash", "Issyk-Kul", "Lake Bled", "Lake Louise", "Lake Tahoe", "Crater Lake", "Loch Ness", "Lake Geneva", "Lake Constance", "Lake Biwa", "Lake Urmia", "Lake Natron", "Lake Retba", "Lake Peyto", "Lake Vostok", "Mono Lake", "Lake Maracaibo", "Lake Ohrid"],
        "max_items": 160,
        "decoys": ["Lake Baikal", "Lake Titicaca", "Dead Sea"],
    },
    {
        "id": "p-waterfalls",
        "packId": "pack-world",
        "slug": "world-waterfalls",
        "promptText": "Name a named waterfall",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Real waterfalls worldwide",
            "granularity": "Waterfall name",
            "scope": "Global",
            "exclusions": "No rivers without the falls name",
            "examples": ["Victoria Falls", "Angel Falls", "Kaieteur Falls"],
        },
        "categories": ["World's highest waterfalls", "Waterfalls of Africa", "Waterfalls of Iceland", "Waterfalls of the United States", "Waterfalls of South America"],
        "titles": ["Niagara Falls", "Victoria Falls", "Angel Falls", "Iguazu Falls", "Yosemite Falls", "Tugela Falls", "Kaieteur Falls", "Gullfoss", "Skógafoss", "Seljalandsfoss", "Dettifoss", "Jog Falls", "Dudhsagar Falls", "Huangguoshu Waterfall", "Ban Gioc–Detian Falls", "Plitvice Lakes National Park", "Rhine Falls", "Sutherland Falls", "Huka Falls", "Multnomah Falls", "Shoshone Falls", "Bridalveil Fall", "Havasu Falls", "Krimml Waterfalls"],
        "max_items": 140,
        "decoys": ["Angel Falls", "Iguazu Falls"],
    },
    {
        "id": "p-seas-oceans",
        "packId": "pack-world",
        "slug": "seas-oceans-straits",
        "promptText": "Name a sea, gulf, bay, or strait",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Marginal seas, gulfs, bays, channels, and straits",
            "granularity": "Full water body name",
            "scope": "Global",
            "exclusions": "No landlocked ponds or swimming pools",
            "examples": ["Adriatic Sea", "Strait of Hormuz", "Bay of Bengal"],
        },
        "categories": ["Marginal seas", "Straits", "Gulfs", "Bays"],
        "titles": ["Mediterranean Sea", "Caribbean Sea", "Baltic Sea", "Red Sea", "Black Sea", "Adriatic Sea", "Aegean Sea", "Arabian Sea", "Coral Sea", "Tasman Sea", "Bering Sea", "North Sea", "Sargasso Sea", "South China Sea", "Sea of Japan", "Andaman Sea", "Persian Gulf", "Gulf of Mexico", "Gulf of Alaska", "Gulf of Guinea", "Bay of Bengal", "Hudson Bay", "San Francisco Bay", "Bay of Biscay", "Strait of Gibraltar", "Strait of Hormuz", "Strait of Malacca", "Bering Strait", "English Channel", "Mozambique Channel", "Drake Passage", "Bosporus", "Dardanelles"],
        "max_items": 160,
        "decoys": ["Sargasso Sea", "Bering Strait"],
    },
    {
        "id": "p-mountain-ranges",
        "packId": "pack-world",
        "slug": "mountain-ranges",
        "promptText": "Name a mountain range",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Real mountain ranges and massifs on Earth",
            "granularity": "Range name (not individual peak)",
            "scope": "Global",
            "exclusions": "No single peaks like Everest or K2",
            "examples": ["Himalayas", "Carpathian Mountains", "Drakensberg"],
        },
        "categories": ["Mountain ranges of Asia", "Mountain ranges of Europe", "Mountain ranges of Africa", "Mountain ranges of North America", "Mountain ranges of South America"],
        "titles": ["Himalayas", "Andes", "Alps", "Rocky Mountains", "Appalachian Mountains", "Ural Mountains", "Caucasus Mountains", "Pyrenees", "Apennine Mountains", "Carpathian Mountains", "Atlas Mountains", "Drakensberg", "Ethiopian Highlands", "Karakoram", "Hindu Kush", "Pamir Mountains", "Tian Shan", "Altai Mountains", "Kunlun Mountains", "Western Ghats", "Eastern Ghats", "Sierra Nevada", "Cascade Range", "Dolomites", "Balkan Mountains", "Scandinavian Mountains", "Southern Alps", "Great Dividing Range", "Zagros Mountains", "Taurus Mountains", "Scottish Highlands"],
        "max_items": 150,
        "decoys": ["Atlas Mountains", "Ural Mountains"],
    },
    {
        "id": "p-world-cities",
        "packId": "pack-world",
        "slug": "world-port-cities",
        "promptText": "Name a non-capital major city",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Notable world cities that are NOT national capitals",
            "granularity": "City name",
            "scope": "Global",
            "exclusions": "No national capitals like Paris, Tokyo, or Cairo",
            "examples": ["Osaka", "Medellín", "Rotterdam"],
        },
        "categories": ["Port cities", "Global cities"],
        "titles": ["New York City", "Shanghai", "Mumbai", "Istanbul", "Osaka", "Sydney", "Melbourne", "Toronto", "Vancouver", "Montreal", "Rio de Janeiro", "São Paulo", "Barcelona", "Munich", "Hamburg", "Milan", "Venice", "Naples", "Marseille", "Lyon", "Manchester", "Edinburgh", "Glasgow", "Rotterdam", "Antwerp", "Zurich", "Geneva", "Porto", "Kraków", "Gdańsk", "Saint Petersburg", "Dubai", "Karachi", "Lahore", "Kolkata", "Bengaluru", "Chennai", "Hyderabad", "Ahmedabad", "Guangzhou", "Shenzhen", "Chengdu", "Chongqing", "Hong Kong", "Busan", "Incheon", "Ho Chi Minh City", "Chiang Mai", "Surabaya", "Penang", "Cebu City", "Auckland", "Cape Town", "Johannesburg", "Durban", "Lagos", "Casablanca", "Marrakesh", "Alexandria", "Mombasa", "Medellín", "Guayaquil", "Valparaíso", "Chicago", "Los Angeles", "San Francisco", "Seattle", "Miami", "Boston", "Houston", "Denver"],
        "max_items": 150,
        "decoys": ["Rotterdam", "Osaka", "Zurich"],
    },
    {
        "id": "p-national-parks",
        "packId": "pack-world",
        "slug": "world-national-parks",
        "promptText": "Name a national park anywhere on Earth",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Official national parks on any continent",
            "granularity": "Park name ('National Park' optional)",
            "scope": "Global",
            "exclusions": "No city parks or amusement parks",
            "examples": ["Serengeti", "Banff", "Torres del Paine"],
        },
        "categories": ["National parks of the United States", "National parks of Canada", "National parks of Africa", "National parks of Europe", "National parks of Japan", "National parks of Australia"],
        "titles": ["Yellowstone National Park", "Yosemite National Park", "Grand Canyon National Park", "Zion National Park", "Glacier National Park", "Acadia National Park", "Banff National Park", "Jasper National Park", "Serengeti National Park", "Kruger National Park", "Etosha National Park", "Bwindi Impenetrable National Park", "Maasai Mara", "Kilimanjaro National Park", "Torres del Paine National Park", "Los Glaciares National Park", "Galápagos National Park", "Iguaçu National Park", "Plitvice Lakes National Park", "Vatnajökull National Park", "Sarek National Park", "Jim Corbett National Park", "Kaziranga National Park", "Ranthambore National Park", "Sundarbans National Park", "Komodo National Park", "Kakadu National Park", "Fiordland National Park", "Arenal Volcano National Park", "Zhangjiajie National Forest Park"],
        "max_items": 160,
        "decoys": ["Banff National Park", "Serengeti National Park"],
    },
    {
        "id": "p-unesco-wonders",
        "packId": "pack-world",
        "slug": "famous-landmarks",
        "promptText": "Name a famous historic landmark or monument",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Real monuments, temples, palaces, towers, or ancient sites",
            "granularity": "Specific landmark name",
            "scope": "Global",
            "exclusions": "No fictional castles or whole countries",
            "examples": ["Petra", "Angkor Wat", "Hampi"],
        },
        "categories": ["World Heritage Sites in Asia", "World Heritage Sites in Europe", "World Heritage Sites in Africa", "World Heritage Sites in South America"],
        "titles": ["Eiffel Tower", "Taj Mahal", "Colosseum", "Great Wall of China", "Machu Picchu", "Petra", "Angkor Wat", "Acropolis of Athens", "Stonehenge", "Pyramids of Giza", "Great Sphinx of Giza", "Chichen Itza", "Christ the Redeemer", "Statue of Liberty", "Sagrada Família", "Alhambra", "Mont-Saint-Michel", "Neuschwanstein Castle", "Hagia Sophia", "Parthenon", "Borobudur", "Bagan", "Sigiriya", "Hampi", "Khajuraho Group of Monuments", "Ajanta Caves", "Ellora Caves", "Brihadeeswarar Temple", "Meenakshi Temple", "Golden Temple", "Qutb Minar", "Forbidden City", "Potala Palace", "Himeji Castle", "Fushimi Inari-taisha", "Kinkaku-ji", "Sydney Opera House", "Moai", "Tikal", "Teotihuacan", "Lalibela", "Great Zimbabwe", "Karnak", "Abu Simbel", "Palmyra", "Persepolis", "Dome of the Rock", "Brandenburg Gate", "Leaning Tower of Pisa", "Kremlin", "Red Square", "Tower of London", "Buckingham Palace", "Big Ben", "Palace of Versailles", "Louvre", "Pompeii", "CN Tower", "Golden Gate Bridge"],
        "max_items": 170,
        "decoys": ["Petra", "Angkor Wat", "Borobudur"],
    },

    # --- Pack: Nature & Life (expansions) ---
    {
        "id": "p-amphibians",
        "packId": "pack-nature",
        "slug": "amphibians-frogs",
        "promptText": "Name a frog, toad, salamander, or newt",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Real amphibian species or well-known groups",
            "granularity": "Common or scientific name",
            "scope": "Global",
            "exclusions": "No reptiles like geckos or lizards",
            "examples": ["Axolotl", "Hellbender", "Olm"],
        },
        "categories": ["Frogs", "Toads", "Salamanders", "Newts", "Caecilians"],
        "titles": ["Axolotl", "Poison dart frog", "Red-eyed tree frog", "American bullfrog", "Glass frog", "Goliath frog", "African clawed frog", "Pac-Man frog", "Wood frog", "Spring peeper", "Cane toad", "Common toad", "Fire-bellied toad", "Surinam toad", "Fire salamander", "Tiger salamander", "Hellbender", "Japanese giant salamander", "Chinese giant salamander", "Olm", "Spotted salamander", "Eastern newt", "Smooth newt", "Great crested newt", "Rough-skinned newt", "Caecilian", "Mudpuppy", "Siren (amphibian)", "Wallace's flying frog", "Desert rain frog", "White's tree frog", "Tomato frog", "Golden toad", "Titicaca water frog", "Hairy frog", "Purple frog"],
        "max_items": 140,
        "decoys": ["Axolotl", "Glass frog"],
    },
    {
        "id": "p-marine-mammals",
        "packId": "pack-nature",
        "slug": "marine-mammals",
        "promptText": "Name a whale, dolphin, seal, or sea mammal",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Marine mammals (cetaceans, pinnipeds, sirenians, otters)",
            "granularity": "Species common name",
            "scope": "Global oceans & rivers",
            "exclusions": "No fish, sharks, or penguins",
            "examples": ["Blue whale", "Vaquita", "Dugong"],
        },
        "categories": ["Whales", "Dolphins", "Seals", "Porpoises", "Marine mammals"],
        "titles": ["Blue whale", "Humpback whale", "Sperm whale", "Fin whale", "Bowhead whale", "Beluga whale", "Narwhal", "Orca", "Minke whale", "Gray whale", "Right whale", "Pilot whale", "Sei whale", "Bryde's whale", "Beaked whale", "Bottlenose dolphin", "Spinner dolphin", "Amazon river dolphin", "Ganges river dolphin", "Irrawaddy dolphin", "Risso's dolphin", "Striped dolphin", "Vaquita", "Harbor porpoise", "Dall's porpoise", "Sea otter", "Marine otter", "Manatee", "Dugong", "Walrus", "Harbor seal", "Leopard seal", "Elephant seal", "Weddell seal", "Harp seal", "Ringed seal", "Monk seal", "California sea lion", "Steller sea lion", "Polar bear"],
        "max_items": 130,
        "decoys": ["Narwhal", "Vaquita", "Dugong"],
    },
    {
        "id": "p-sharks-rays",
        "packId": "pack-nature",
        "slug": "sharks-and-rays",
        "promptText": "Name a shark, ray, or skate species",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Cartilaginous fish (sharks, rays, skates, chimaeras)",
            "granularity": "Common species name",
            "scope": "Global",
            "exclusions": "No dolphins, whales, or bony fish",
            "examples": ["Great white shark", "Wobbegong", "Sawfish"],
        },
        "categories": ["Sharks", "Rays (fish)", "Carpet sharks", "Hammerhead sharks", "Skates"],
        "titles": ["Great white shark", "Tiger shark", "Bull shark", "Whale shark", "Basking shark", "Hammerhead shark", "Great hammerhead", "Nurse shark", "Lemon shark", "Blue shark", "Shortfin mako shark", "Oceanic whitetip shark", "Goblin shark", "Greenland shark", "Megamouth shark", "Thresher shark", "Wobbegong", "Zebra shark", "Leopard shark", "Blacktip reef shark", "Whitetip reef shark", "Sand tiger shark", "Cookiecutter shark", "Port Jackson shark", "Frilled shark", "Porbeagle", "Blacktip shark", "Bonnethead", "Angelshark", "Epaulette shark", "Manta ray", "Giant oceanic manta ray", "Spotted eagle ray", "Stingray", "Blue-spotted ribbontail ray", "Electric ray", "Smalltooth sawfish", "Bowmouth guitarfish", "Ghost shark"],
        "max_items": 130,
        "decoys": ["Goblin shark", "Greenland shark", "Wobbegong"],
    },
    {
        "id": "p-insects",
        "packId": "pack-nature",
        "slug": "insects-and-beetles",
        "promptText": "Name an insect",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Real insects (beetles, ants, bees, flies, bugs, butterflies)",
            "granularity": "Insect name",
            "scope": "Global",
            "exclusions": "No spiders, scorpions, ticks, or centipedes",
            "examples": ["Honey bee", "Hercules beetle", "Mayfly"],
        },
        "categories": ["Beetles", "Butterflies", "Ants", "Bees", "Dragonflies", "Moths"],
        "titles": ["Honey bee", "Bumblebee", "Carpenter bee", "Orchid bee", "Sweat bee", "Monarch butterfly", "Swallowtail butterfly", "Morpho", "Luna moth", "Atlas moth", "Death's-head hawkmoth", "Silkworm", "Ladybug", "Hercules beetle", "Stag beetle", "Dung beetle", "Jewel beetle", "Bombardier beetle", "Goliath beetle", "Firefly", "Rhinoceros beetle", "Weevil", "Leafcutter ant", "Fire ant", "Bullet ant", "Carpenter ant", "Army ant", "Honey pot ant", "Dragonfly", "Damselfly", "Praying mantis", "Orchid mantis", "Stick insect", "Leaf insect", "Cicada", "Cricket", "Grasshopper", "Locust", "Katydid", "Termite", "Cockroach", "Earwig", "Mayfly", "Caddisfly", "Lacewing", "Silverfish", "Flea", "Mosquito", "Crane fly", "Hoverfly", "Wasp", "Yellowjacket", "Hornet", "Asian giant hornet", "Velvet ant", "Aphid", "Water strider", "Backswimmer", "Bed bug", "Stink bug"],
        "max_items": 170,
        "decoys": ["Praying mantis", "Hercules beetle", "Cicada"],
    },
    {
        "id": "p-flowers",
        "packId": "pack-nature",
        "slug": "flowers-and-blooms",
        "promptText": "Name a flower or flowering plant",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Real flower species or genera",
            "granularity": "Common flower name",
            "scope": "Global",
            "exclusions": "No mushrooms, mosses, or ferns",
            "examples": ["Rose", "Edelweiss", "Rafflesia"],
        },
        "categories": ["Ornamental flowers", "Orchids", "Roses", "Wildflowers", "Garden plants"],
        "titles": ["Rose", "Tulip", "Sunflower", "Daisy", "Lily", "Orchid", "Lotus", "Jasmine", "Lavender", "Hibiscus", "Marigold", "Daffodil", "Chrysanthemum", "Peony", "Hydrangea", "Dahlia", "Carnation", "Iris", "Poppy", "Magnolia", "Camellia", "Azalea", "Rhododendron", "Begonia", "Geranium", "Zinnia", "Petunia", "Snapdragon", "Foxglove", "Bluebell", "Buttercup", "Dandelion", "Edelweiss", "Forget-me-not", "Snowdrop", "Crocus", "Hyacinth", "Freesia", "Gardenia", "Plumeria", "Bougainvillea", "Poinsettia", "Protea", "Rafflesia", "Titan arum", "Bird of paradise", "Anthurium", "Calla lily", "Water lily", "Wisteria", "Morning glory", "Sweet pea", "Aster", "Cosmos (plant)", "Clematis", "Honeysuckle", "Lilac", "Violet", "Pansy", "Amaryllis", "Ranunculus", "Fuchsia", "Calendula", "Yarrow", "Chamomile"],
        "max_items": 170,
        "decoys": ["Edelweiss", "Protea", "Rafflesia"],
    },
    {
        "id": "p-gemstones",
        "packId": "pack-nature",
        "slug": "gemstones-minerals",
        "promptText": "Name a gemstone or crystal mineral",
        "categoryDomain": "Nature",
        "categoryType": "mineral",
        "contract": {
            "accepts": "Precious, semi-precious, and organic gemstones/minerals",
            "granularity": "Gem or mineral name",
            "scope": "Global",
            "exclusions": "No fictional gems like Kryptonite or Kyber",
            "examples": ["Emerald", "Tanzanite", "Alexandrite"],
        },
        "categories": ["Gemstones", "Silicate minerals", "Oxide minerals", "Quartz varieties"],
        "titles": ["Diamond", "Ruby", "Sapphire", "Emerald", "Amethyst", "Topaz", "Opal", "Aquamarine", "Garnet", "Peridot", "Turquoise", "Citrine", "Jade", "Jadeite", "Nephrite", "Tourmaline", "Tanzanite", "Alexandrite", "Spinel", "Zircon", "Morganite", "Kunzite", "Lapis lazuli", "Malachite", "Onyx", "Obsidian", "Agate", "Carnelian", "Jasper", "Tiger's eye", "Moonstone", "Sunstone", "Labradorite", "Amazonite", "Rhodonite", "Rhodochrosite", "Chrysoprase", "Chrysoberyl", "Beryl", "Heliodor", "Goshenite", "Iolite", "Kyanite", "Larimar", "Charoite", "Sugilite", "Ametrine", "Smoky quartz", "Rose quartz", "Chalcedony", "Bloodstone", "Amber", "Pearl", "Coral", "Jet (lignite)", "Moissanite", "Benitoite", "Painite", "Taaffeite", "Fluorite", "Pyrite", "Bismuth", "Sodalite", "Aventurine"],
        "max_items": 140,
        "decoys": ["Tanzanite", "Alexandrite", "Labradorite"],
    },
    {
        "id": "p-fungi",
        "packId": "pack-nature",
        "slug": "mushrooms-fungi",
        "promptText": "Name a mushroom or fungus",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Edible, wild, medicinal, or notable fungi/mushrooms",
            "granularity": "Common or genus name",
            "scope": "Global",
            "exclusions": "No plants, algae, or bacteria",
            "examples": ["Shiitake", "Chanterelle", "Lion's mane"],
        },
        "categories": ["Edible fungi", "Poisonous fungi", "Bioluminescent fungi", "Medicinal fungi"],
        "titles": ["Shiitake", "Portobello mushroom", "Oyster mushroom", "Enokitake", "Maitake", "Porcini", "Chanterelle", "Morel", "Truffle", "Matsutake", "Lion's mane", "Reishi", "Cordyceps", "Turkey tail", "Fly agaric", "Death cap", "Destroying angel", "King oyster mushroom", "Shimeji", "Wood ear", "Snow fungus", "Chaga", "Puffball", "Shaggy ink cap", "Parasol mushroom", "Honey fungus", "Chicken of the woods", "Hen of the woods", "Black trumpet", "Hedgehog mushroom", "Lobster mushroom", "Milk cap", "Saffron milk cap", "Paddy straw mushroom", "Caesar's mushroom", "Baker's yeast", "Brewer's yeast", "Penicillium", "Stinkhorn", "Earthstar", "Bird's nest fungus", "Blewit", "Velvet foot", "Jack-o'-lantern mushroom", "Fairy ring mushroom"],
        "max_items": 120,
        "decoys": ["Morel", "Chanterelle", "Lion's mane"],
    },
    {
        "id": "p-primates",
        "packId": "pack-nature",
        "slug": "primates",
        "promptText": "Name a primate (ape, monkey, or lemur)",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Real non-human primates (apes, monkeys, lemurs, tarsiers, lorises)",
            "granularity": "Species or common group name",
            "scope": "Global",
            "exclusions": "No sloths, raccoons, or fictional apes",
            "examples": ["Chimpanzee", "Aye-aye", "Proboscis monkey"],
        },
        "categories": ["Primates", "Lemurs", "New World monkeys", "Old World monkeys", "Gibbons"],
        "titles": ["Chimpanzee", "Bonobo", "Gorilla", "Orangutan", "Gibbon", "Siamang", "Ring-tailed lemur", "Aye-aye", "Indri", "Mouse lemur", "Sifaka", "Red ruffed lemur", "Baboon", "Mandrill", "Drill (animal)", "Proboscis monkey", "Japanese macaque", "Rhesus macaque", "Capuchin monkey", "Spider monkey", "Howler monkey", "Squirrel monkey", "Woolly monkey", "Emperor tamarin", "Golden lion tamarin", "Marmoset", "Pygmy marmoset", "Tarsier", "Slow loris", "Slender loris", "Galago", "Potto", "Vervet monkey", "Colobus", "Langur", "Snub-nosed monkey", "Gelada", "Patas monkey", "Uakari", "Titi monkey", "Night monkey", "Saki monkey", "Barbary macaque"],
        "max_items": 120,
        "decoys": ["Aye-aye", "Bonobo", "Mandrill"],
    },

    # --- Pack: Global Table (expansions) ---
    {
        "id": "p-soups-stews",
        "packId": "pack-food",
        "slug": "soups-and-stews",
        "promptText": "Name a soup or stew from any cuisine",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Traditional soups, broths, chowders, and stews worldwide",
            "granularity": "Dish name",
            "scope": "Global",
            "exclusions": "No dry salads or solid sandwiches",
            "examples": ["Ramen", "Pho", "Cullen skink"],
        },
        "categories": ["Soups", "Stews", "Noodle soups", "Cold soups"],
        "titles": ["Ramen", "Pho", "Miso soup", "Tom yum", "Tom kha gai", "Laksa", "Borscht", "Minestrone", "Gazpacho", "Clam chowder", "French onion soup", "Bouillabaisse", "Gumbo", "Jambalaya", "Pozole", "Menudo (soup)", "Sopa de tortilla", "Sancocho", "Feijoada", "Mulligatawny", "Sambar (dish)", "Rasam", "Dal", "Nihari", "Haleem", "Shakshuka", "Harira", "Egusi soup", "Pepper soup", "Groundnut stew", "Matzo ball soup", "Avgolemono", "Goulash", "Żurek", "Solyanka", "Okroshka", "Kharcho", "Udon", "Soboro", "Wonton soup", "Hot and sour soup", "Egg drop soup", "Sinigang", "Tinola", "Bulalo", "Soto (food)", "Rawon", "Bakso", "Sundubu-jjigae", "Kimchi-jjigae", "Samgyetang", "Seolleongtang", "Cullen skink", "Cock-a-leekie", "Caldo verde", "Ribollita", "Stracciatella (soup)", "Zuppa toscana", "Lobio", "Vichyssoise", "Bisque", "Pot-au-feu", "Ratatouille", "Tagine", "Irish stew", "Beef bourguignon", "Chili con carne", "Cioppino", "Corn chowder", "Split pea soup", "Lentil soup"],
        "max_items": 160,
        "decoys": ["Borscht", "Gazpacho", "Bouillabaisse"],
    },
    {
        "id": "p-desserts",
        "packId": "pack-food",
        "slug": "world-desserts",
        "promptText": "Name a dessert, cake, or sweet pastry",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Traditional desserts, pastries, puddings, and confections",
            "granularity": "Specific dessert name",
            "scope": "Global",
            "exclusions": "No plain raw fruit or savory entrees",
            "examples": ["Tiramisu", "Baklava", "Kulfi"],
        },
        "categories": ["Desserts", "Cakes", "Pastries", "Frozen desserts", "Custard desserts"],
        "titles": ["Tiramisu", "Baklava", "Crème brûlée", "Mousse", "Panna cotta", "Gelato", "Sorbet", "Macaron", "Éclair", "Profiterole", "Mille-feuille", "Cannoli", "Sfogliatella", "Pavlova", "Churro", "Tres leches cake", "Flan", "Alfajor", "Brigadeiro", "Beignet", "Croissant", "Pain au chocolat", "Kouign-amann", "Madeleine", "Canelé", "Black Forest cake", "Sachertorte", "Apple strudel", "Kaiserschmarrn", "Tarte Tatin", "Clafoutis", "Pastel de nata", "Biscoff", "Stroopwafel", "Kanelbulle", "Trifle", "Banoffee pie", "Sticky toffee pudding", "Eton mess", "Scone", "Cheesecake", "Key lime pie", "Pecan pie", "Pumpkin pie", "Brownie", "S'more", "Mochi", "Dorayaki", "Taiyaki", "Matcha ice cream", "Kakigōri", "Bingsu", "Hotteok", "Mooncake", "Egg tart", "Mango sticky rice", "Halo-halo", "Leche flan", "Cendol", "Kuih", "Kulfi", "Gulab jamun", "Jalebi", "Rasgulla", "Rasmalai", "Kheer", "Halwa", "Laddu", "Barfi", "Mysore pak", "Payasam", "Kunafa", "Qatayef", "Lokum", "Halvah", "Basbousa", "Malva pudding", "Koeksisters", "Cassata", "Zeppole", "Zabaglione"],
        "max_items": 170,
        "decoys": ["Tiramisu", "Baklava", "Kouign-amann"],
    },
    {
        "id": "p-cocktails",
        "packId": "pack-food",
        "slug": "classic-cocktails",
        "promptText": "Name a cocktail or mixed drink",
        "categoryDomain": "Food",
        "categoryType": "drink",
        "contract": {
            "accepts": "Recognized classic or modern cocktails and mocktails",
            "granularity": "Drink name",
            "scope": "Global",
            "exclusions": "No single straight spirits like plain vodka",
            "examples": ["Mojito", "Negroni", "Vesper"],
        },
        "categories": ["IBA official cocktails", "Cocktails with gin", "Cocktails with rum", "Cocktails with whiskey"],
        "titles": ["Mojito", "Margarita", "Martini", "Negroni", "Old fashioned", "Manhattan", "Daiquiri", "Piña colada", "Cosmopolitan", "Espresso martini", "Bloody Mary", "Mai Tai", "Moscow mule", "Whiskey sour", "Aperol spritz", "Mimosa", "Bellini", "Paloma", "Caipirinha", "Pisco sour", "Sazerac", "Mint julep", "Dark 'n' stormy", "Gin and tonic", "Tom Collins", "French 75", "Aviation", "Last Word", "Boulevardier", "Vesper", "Sidecar", "White Russian", "Black Russian", "Long Island iced tea", "Sex on the Beach", "Tequila sunrise", "Hurricane", "Zombie", "Planter's punch", "Cuba libre", "Amaretto sour", "Penicillin", "Paper Plane", "Jungle Bird", "Clover Club", "Corpse Reviver", "Gimlet", "Bramble", "Kir Royale", "Singapore Sling", "Irish coffee", "B-52", "Grasshopper", "Mudslide", "Alexander", "Rob Roy", "Rusty Nail", "Painkiller", "Tuxedo", "Ramos gin fizz", "Bees Knees", "Vieux Carré", "Hugo", "Michelada", "Fernet con coca", "Shirley Temple", "Arnold Palmer", "Roy Rogers"],
        "max_items": 140,
        "decoys": ["Negroni", "Sazerac", "Aviation"],
    },
    {
        "id": "p-nuts-seeds",
        "packId": "pack-food",
        "slug": "nuts-seeds-legumes",
        "promptText": "Name a nut, edible seed, or bean/legume",
        "categoryDomain": "Food",
        "categoryType": "ingredient",
        "contract": {
            "accepts": "Edible nuts, culinary seeds, beans, lentils, and peas",
            "granularity": "Ingredient name",
            "scope": "Global",
            "exclusions": "No processed candy bars",
            "examples": ["Pistachio", "Macadamia", "Azuki bean"],
        },
        "categories": ["Edible nuts and seeds", "Edible legumes"],
        "titles": ["Almond", "Walnut", "Cashew", "Pistachio", "Hazelnut", "Pecan", "Macadamia", "Brazil nut", "Pine nut", "Chestnut", "Peanut", "Acorn", "Hickory nut", "Kola nut", "Candlenut", "Tiger nut", "Betel nut", "Pili nut", "Ginkgo nut", "Sesame", "Sunflower seed", "Pumpkin seed", "Chia seed", "Flaxseed", "Hemp seed", "Poppy seed", "Caraway", "Fennel seed", "Nigella", "Watermelon seed", "Lotus seed", "Chickpea", "Lentil", "Black bean", "Kidney bean", "Pinto bean", "Navy bean", "Cannellini bean", "Fava bean", "Lima bean", "Mung bean", "Azuki bean", "Black-eyed pea", "Pigeon pea", "Soybean", "Edamame", "Green pea", "Snow pea", "Sugar snap pea", "Split pea", "Lupin bean", "Tepary bean", "Moth bean", "Urad dal", "Tamarind", "Carob", "Quinoa", "Amaranth", "Buckwheat"],
        "max_items": 120,
        "decoys": ["Macadamia", "Pine nut", "Azuki bean"],
    },
    {
        "id": "p-sauces",
        "packId": "pack-food",
        "slug": "sauces-condiments",
        "promptText": "Name a sauce, dip, or condiment",
        "categoryDomain": "Food",
        "categoryType": "ingredient",
        "contract": {
            "accepts": "Culinary sauces, dips, pastes, relishes, and condiments",
            "granularity": "Sauce/condiment name",
            "scope": "Global",
            "exclusions": "No plain water or whole raw steak",
            "examples": ["Pesto", "Gochujang", "Tkemali"],
        },
        "categories": ["Sauces", "Condiments", "Dips", "Chutneys", "Hot sauces"],
        "titles": ["Ketchup", "Mustard", "Mayonnaise", "Soy sauce", "Sriracha", "Tabasco sauce", "Worcestershire sauce", "Fish sauce", "Oyster sauce", "Hoisin sauce", "Teriyaki", "Gochujang", "Doenjang", "Ssamjang", "Miso", "Ponzu", "Yuzu kosho", "Wasabi", "Tahini", "Hummus", "Baba ghanoush", "Tzatziki", "Harissa", "Chermoula", "Zhoug", "Muhammara", "Toum", "Pesto", "Marinara sauce", "Alfredo sauce", "Carbonara", "Bolognese sauce", "Béchamel sauce", "Hollandaise sauce", "Béarnaise sauce", "Velouté sauce", "Espagnole sauce", "Aioli", "Romesco", "Chimichurri", "Mole", "Salsa", "Guacamole", "Pico de gallo", "Sour cream", "Chutney", "Raita", "Achar", "Sambal", "Kecap manis", "Nuoc cham", "Nam pla", "Shrimp paste", "Vegemite", "Marmite", "Bovril", "Barbecue sauce", "Ranch dressing", "Caesar dressing", "Thousand Island dressing", "Tartar sauce", "Remoulade", "Vinaigrette", "Balsamic vinegar", "Apple cider vinegar", "Mirin", "Chili crisp", "Tkemali", "Ajvar", "Satay sauce", "Peanut sauce"],
        "max_items": 150,
        "decoys": ["Gochujang", "Chimichurri", "Harissa"],
    },
    {
        "id": "p-herbs-culinary",
        "packId": "pack-food",
        "slug": "culinary-herbs",
        "promptText": "Name a culinary herb",
        "categoryDomain": "Food",
        "categoryType": "ingredient",
        "contract": {
            "accepts": "Leafy herbs used for flavoring food or tea",
            "granularity": "Herb name",
            "scope": "Global",
            "exclusions": "No synthetic chemicals or non-edible weeds",
            "examples": ["Basil", "Tarragon", "Shiso"],
        },
        "categories": ["Culinary herbs"],
        "titles": ["Basil", "Thai basil", "Holy basil", "Parsley", "Cilantro", "Mint", "Peppermint", "Spearmint", "Rosemary", "Thyme", "Oregano", "Sage", "Dill", "Chives", "Tarragon", "Marjoram", "Savory", "Chervil", "Bay leaf", "Lemongrass", "Shiso", "Perilla", "Kaffir lime", "Curry leaf", "Fenugreek", "Borage", "Lovage", "Sorrel", "Lemon balm", "Lemon verbena", "Hyssop", "Culantro", "Epazote", "Huacatay", "Papalo", "Rau ram", "Celandine", "Mugwort", "Pandan", "Saffron", "Stevia", "Angelica", "Myrtle", "Sumac"],
        "max_items": 110,
        "decoys": ["Tarragon", "Shiso", "Chervil"],
    },
    {
        "id": "p-fermented-drinks",
        "packId": "pack-food",
        "slug": "non-alcoholic-drinks",
        "promptText": "Name a coffee, tea, or traditional beverage",
        "categoryDomain": "Food",
        "categoryType": "drink",
        "contract": {
            "accepts": "Coffee drinks, tea varieties, juices, and traditional non-alcoholic drinks",
            "granularity": "Beverage name",
            "scope": "Global",
            "exclusions": "No cocktails or straight spirits",
            "examples": ["Matcha", "Horchata", "Kombucha"],
        },
        "categories": ["Coffee drinks", "Herbal teas", "Non-alcoholic drinks"],
        "titles": ["Espresso", "Cappuccino", "Latte", "Americano", "Flat white", "Macchiato", "Cortado", "Ristretto", "Affogato", "Cold brew", "Turkish coffee", "Irish coffee", "Matcha", "Sencha", "Oolong", "Darjeeling tea", "Assam tea", "Earl Grey tea", "Chamomile tea", "Hibiscus tea", "Rooibos", "Yerba mate", "Masala chai", "Bubble tea", "Kombucha", "Kefir", "Lassi", "Ayran", "Doogh", "Horchata", "Jamaica", "Tamarind drink", "Ginger beer", "Root beer", "Birch beer", "Kvass", "Sarsaparilla", "Lemonade", "Limeade", "Hot chocolate", "Cider", "Smoothie", "Milkshake", "Soda", "Tonic water", "Sparkling water", "Coconut water", "Barley tea", "Genmaicha", "Pu-erh", "White tea", "Jasmine tea", "Chrysanthemum tea", "Butterfly pea tea", "Karkadeh", "Salep", "Atole", "Chicha morada", "Falooda", "Thandai", "Sattu"],
        "max_items": 130,
        "decoys": ["Rooibos", "Horchata", "Yerba mate"],
    },

    # --- Pack: Cosmos & Science (expansions) ---
    {
        "id": "p-galaxies-nebulae",
        "packId": "pack-science",
        "slug": "galaxies-and-nebulae",
        "promptText": "Name a real galaxy, nebula, or star cluster",
        "categoryDomain": "Science",
        "categoryType": "astronomy",
        "contract": {
            "accepts": "Catalogued real galaxies, nebulae, or star clusters",
            "granularity": "Common or Messier/NGC name",
            "scope": "Observable universe",
            "exclusions": "No fictional galaxies like Star Wars",
            "examples": ["Andromeda Galaxy", "Crab Nebula", "Pleiades"],
        },
        "categories": ["Spiral galaxies", "Emission nebulae", "Planetary nebulae", "Open clusters"],
        "titles": ["Milky Way", "Andromeda Galaxy", "Triangulum Galaxy", "Large Magellanic Cloud", "Small Magellanic Cloud", "Whirlpool Galaxy", "Sombrero Galaxy", "Pinwheel Galaxy", "Cartwheel Galaxy", "Centaurus A", "Messier 87", "Black Eye Galaxy", "Cigar Galaxy", "Bode's Galaxy", "Sunflower Galaxy", "Tadpole Galaxy", "Antennae Galaxies", "Orion Nebula", "Crab Nebula", "Eagle Nebula", "Carina Nebula", "Ring Nebula", "Helix Nebula", "Horsehead Nebula", "Lagoon Nebula", "Trifid Nebula", "Rosette Nebula", "Tarantula Nebula", "Butterfly Nebula", "Cat's Eye Nebula", "Veil Nebula", "Dumbbell Nebula", "Crab Pulsar", "Pillars of Creation", "Boomerang Nebula", "Hourglass Nebula", "Pleiades", "Hyades", "Omega Centauri", "Beehive Cluster", "Double Cluster", "Jewel Box"],
        "max_items": 140,
        "decoys": ["Sombrero Galaxy", "Crab Nebula", "Pleiades"],
    },
    {
        "id": "p-spacecraft",
        "packId": "pack-science",
        "slug": "space-missions",
        "promptText": "Name a real spacecraft, probe, or space mission",
        "categoryDomain": "Science",
        "categoryType": "astronomy",
        "contract": {
            "accepts": "Real uncrewed probes, telescopes, capsules, stations, or missions",
            "granularity": "Vehicle or mission name",
            "scope": "Human spaceflight history",
            "exclusions": "No sci-fi ships like Enterprise or Millennium Falcon",
            "examples": ["Voyager 1", "Cassini", "Chandrayaan-3"],
        },
        "categories": ["Space probes", "Space telescopes", "Mars rovers", "Space stations"],
        "titles": ["Apollo 11", "Voyager 1", "Voyager 2", "Pioneer 10", "New Horizons", "Cassini–Huygens", "Juno (spacecraft)", "Galileo (spacecraft)", "Rosetta (spacecraft)", "Philae (spacecraft)", "OSIRIS-REx", "Hayabusa2", "Parker Solar Probe", "Sputnik 1", "International Space Station", "Tiangong space station", "Mir", "Skylab", "Hubble Space Telescope", "James Webb Space Telescope", "Chandra X-ray Observatory", "Spitzer Space Telescope", "Kepler space telescope", "TESS", "Gaia (spacecraft)", "Euclid (spacecraft)", "Curiosity (rover)", "Perseverance (rover)", "Opportunity (rover)", "Spirit (rover)", "Sojourner (rover)", "Ingenuity (helicopter)", "InSight", "Viking 1", "Chandrayaan-3", "Mangalyaan", "Aditya-L1", "Luna 2", "BepiColombo", "Juice (spacecraft)", "DART", "Dragon 2", "Starship", "Falcon 9", "Saturn V", "Space Shuttle", "Soyuz", "Ariane 5", "Vostok 1", "Artemis 1", "Lucy (spacecraft)", "Psyche (spacecraft)", "Europa Clipper"],
        "max_items": 140,
        "decoys": ["Cassini–Huygens", "New Horizons", "Chandrayaan-3"],
    },
    {
        "id": "p-stars",
        "packId": "pack-science",
        "slug": "named-stars",
        "promptText": "Name a real star (other than the Sun)",
        "categoryDomain": "Science",
        "categoryType": "astronomy",
        "contract": {
            "accepts": "Individual real stars outside our Solar System",
            "granularity": "Proper star name",
            "scope": "Milky Way & nearby",
            "exclusions": "No planets, constellations, or the Sun",
            "examples": ["Sirius", "Betelgeuse", "Tabby's Star"],
        },
        "categories": ["Brightest stars", "Red supergiants", "Main-sequence stars"],
        "titles": ["Sirius", "Canopus", "Arcturus", "Alpha Centauri", "Proxima Centauri", "Vega", "Capella", "Rigel", "Procyon", "Betelgeuse", "Achernar", "Hadar", "Altair", "Acrux", "Aldebaran", "Antares", "Spica", "Pollux", "Fomalhaut", "Deneb", "Mimosa", "Regulus", "Adhara", "Castor", "Polaris", "Bellatrix", "Alnilam", "Alnitak", "Mintaka", "Mirfak", "Alpheratz", "Algol", "Barnard's Star", "UY Scuti", "VY Canis Majoris", "Stephenson 2-18", "Eta Carinae", "Mira", "TRAPPIST-1", "51 Pegasi", "Tabby's Star", "Wolf 359", "Tau Ceti", "Epsilon Eridani", "Gliese 581", "Luhman 16", "WR 104"],
        "max_items": 120,
        "decoys": ["Betelgeuse", "Polaris", "Alpha Centauri"],
    },
    {
        "id": "p-medical-bones",
        "packId": "pack-science",
        "slug": "human-bones-muscles",
        "promptText": "Name a bone or muscle in the human body",
        "categoryDomain": "Science",
        "categoryType": "anatomy",
        "contract": {
            "accepts": "Named bones or major skeletal muscles of humans",
            "granularity": "Common or anatomical name",
            "scope": "Human anatomy",
            "exclusions": "No internal organs like liver or lungs",
            "examples": ["Femur", "Stapes", "Sartorius"],
        },
        "categories": ["Bones of the human body", "Muscles of the human body"],
        "titles": ["Femur", "Tibia", "Fibula", "Humerus", "Radius", "Ulna", "Clavicle", "Scapula", "Sternum", "Patella", "Mandible", "Maxilla", "Cranium", "Vertebra", "Sacrum", "Coccyx", "Pelvis", "Ilium", "Ischium", "Pubis", "Rib", "Stapes", "Incus", "Malleus", "Hyoid bone", "Carpals", "Metacarpals", "Phalanges", "Tarsals", "Talus", "Calcaneus", "Biceps", "Triceps", "Deltoid", "Pectoralis major", "Latissimus dorsi", "Trapezius", "Quadriceps", "Hamstring", "Gastrocnemius", "Soleus", "Gluteus maximus", "Rectus abdominis", "External oblique", "Sartorius", "Sternocleidomastoid", "Masseter", "Temporalis", "Diaphragm", "Psoas", "Tibialis anterior", "Rhomboid", "Infraspinatus", "Supraspinatus", "Gracilis", "Tensor fasciae latae"],
        "max_items": 140,
        "decoys": ["Stapes", "Clavicle", "Sartorius"],
    },
    {
        "id": "p-scientists",
        "packId": "pack-science",
        "slug": "famous-scientists",
        "promptText": "Name a real scientist or mathematician",
        "categoryDomain": "Science",
        "categoryType": "person",
        "contract": {
            "accepts": "Historical or living scientists, physicists, chemists, biologists, or mathematicians",
            "granularity": "Full name",
            "scope": "Global",
            "exclusions": "No fictional scientists like Tony Stark",
            "examples": ["Marie Curie", "Emmy Noether", "Srinivasa Ramanujan"],
        },
        "categories": ["Nobel laureates in Physics", "Nobel laureates in Chemistry", "Fields Medalists", "Mathematicians"],
        "titles": ["Albert Einstein", "Isaac Newton", "Marie Curie", "Charles Darwin", "Galileo Galilei", "Nikola Tesla", "Michael Faraday", "James Clerk Maxwell", "Niels Bohr", "Werner Heisenberg", "Erwin Schrödinger", "Paul Dirac", "Richard Feynman", "Stephen Hawking", "Carl Sagan", "Katherine Johnson", "Rosalind Franklin", "Ada Lovelace", "Alan Turing", "Grace Hopper", "Claude Shannon", "John von Neumann", "Leonhard Euler", "Carl Friedrich Gauss", "Bernhard Riemann", "Srinivasa Ramanujan", "Emmy Noether", "Blaise Pascal", "Pierre de Fermat", "Euclid", "Archimedes", "Al-Khwarizmi", "Ibn al-Haytham", "Dmitri Mendeleev", "Louis Pasteur", "Gregor Mendel", "Alexander Fleming", "Jonas Salk", "Rachel Carson", "Jane Goodall", "Barbara McClintock", "Subrahmanyan Chandrasekhar", "C. V. Raman", "Satyendra Nath Bose", "Homi J. Bhabha", "Chien-Shiung Wu", "Lise Meitner", "Dorothy Hodgkin", "Linus Pauling", "Max Planck", "Robert Oppenheimer", "Johannes Kepler", "Tycho Brahe", "Nicolaus Copernicus", "Edwin Hubble", "Vera Rubin", "Jocelyn Bell Burnell", "Terence Tao", "Maryam Mirzakhani", "Kurt Gödel", "David Hilbert", "Sofya Kovalevskaya"],
        "max_items": 160,
        "decoys": ["Nikola Tesla", "Ada Lovelace", "Emmy Noether"],
    },
    {
        "id": "p-math-concepts",
        "packId": "pack-science",
        "slug": "math-concepts-theorems",
        "promptText": "Name a mathematical theorem, number, or shape",
        "categoryDomain": "Science",
        "categoryType": "concept",
        "contract": {
            "accepts": "Recognized theorems, famous constants, polygons, polyhedra, or curves",
            "granularity": "Standard mathematical name",
            "scope": "Global",
            "exclusions": "No plain single digits like '3'",
            "examples": ["Pythagorean theorem", "Icosahedron", "Euler's identity"],
        },
        "categories": ["Polyhedra", "Mathematical constants", "Theorems"],
        "titles": ["Pythagorean theorem", "Fermat's Last Theorem", "Euler's identity", "Central limit theorem", "Bayes' theorem", "Fundamental theorem of calculus", "Gödel's incompleteness theorems", "Prime number theorem", "Four color theorem", "Binomial theorem", "Golden ratio", "Pi", "Euler's number", "Fibonacci sequence", "Prime number", "Mersenne prime", "Complex number", "Quaternion", "Fractal", "Mandelbrot set", "Sierpiński triangle", "Möbius strip", "Klein bottle", "Torus", "Tetrahedron", "Octahedron", "Dodecahedron", "Icosahedron", "Pentagon", "Hexagon", "Heptagon", "Octagon", "Nonagon", "Decagon", "Hendecagon", "Dodecagon", "Parallelogram", "Trapezoid", "Rhombus", "Ellipse", "Parabola", "Hyperbola", "Catenary", "Cycloid", "Lemniscate", "Logarithm", "Derivative", "Integral", "Matrix", "Eigenvalue", "Topology", "Graph theory", "Googol", "Googolplex"],
        "max_items": 120,
        "decoys": ["Möbius strip", "Golden ratio", "Icosahedron"],
    },

    # --- Pack: History & Empires ---
    {
        "id": "p-ancient-civilizations",
        "packId": "pack-history",
        "slug": "historic-empires",
        "promptText": "Name a historic empire or ancient civilization",
        "categoryDomain": "History",
        "categoryType": "entity",
        "contract": {
            "accepts": "Historical empires, dynasties, kingdoms, or ancient civilizations",
            "granularity": "Empire/civilization name",
            "scope": "Global history",
            "exclusions": "No purely modern countries unless referencing the historic empire",
            "examples": ["Roman Empire", "Maurya Empire", "Srivijaya"],
        },
        "categories": ["Former empires", "Ancient civilizations"],
        "titles": ["Roman Empire", "Byzantine Empire", "Ottoman Empire", "Mongol Empire", "British Empire", "Spanish Empire", "Portuguese Empire", "French Empire", "Achaemenid Empire", "Sassanian Empire", "Parthian Empire", "Maurya Empire", "Gupta Empire", "Mughal Empire", "Chola dynasty", "Vijayanagara Empire", "Maratha Empire", "Delhi Sultanate", "Qing dynasty", "Ming dynasty", "Tang dynasty", "Song dynasty", "Han dynasty", "Qin dynasty", "Khmer Empire", "Srivijaya", "Majapahit", "Inca Empire", "Aztec Empire", "Maya civilization", "Olmec", "Ancient Egypt", "Sumer", "Akkadian Empire", "Babylonia", "Assyria", "Hittites", "Phoenicia", "Carthage", "Ancient Greece", "Macedon", "Mali Empire", "Songhai Empire", "Ghana Empire", "Kingdom of Aksum", "Kingdom of Kush", "Great Zimbabwe", "Ethiopian Empire", "Austro-Hungarian Empire", "Holy Roman Empire", "Russian Empire", "Swedish Empire", "Tokugawa shogunate", "Umāyyad Caliphate", "Abbasid Caliphate", "Fatimid Caliphate", "Safavid Iran", "Timurid Empire", "Inca", "Minoan civilization", "Mycenaean Greece", "Indus Valley Civilisation", "Etruscan civilization"],
        "max_items": 160,
        "decoys": ["Byzantine Empire", "Chola dynasty", "Mali Empire"],
    },
    {
        "id": "p-famous-inventions",
        "packId": "pack-history",
        "slug": "famous-inventions",
        "promptText": "Name a world-changing invention or machine",
        "categoryDomain": "History",
        "categoryType": "artifact",
        "contract": {
            "accepts": "Real historical or modern inventions and engineered devices",
            "granularity": "Invention name",
            "scope": "Global history",
            "exclusions": "No natural objects like trees or moons",
            "examples": ["Printing press", "Compass", "Astrolabe"],
        },
        "categories": ["Inventions", "History of technology"],
        "titles": ["Wheel", "Printing press", "Compass", "Gunpowder", "Paper", "Steam engine", "Internal combustion engine", "Electric light bulb", "Telephone", "Telegraph", "Radio", "Television", "Transistor", "Microprocessor", "Integrated circuit", "Internet", "World Wide Web", "GPS", "Radar", "Sonar", "Laser", "X-ray", "MRI", "Penicillin", "Vaccine", "Stethoscope", "Microscope", "Telescope", "Astrolabe", "Sextant", "Sundial", "Mechanical clock", "Spinning jenny", "Cotton gin", "Plow", "Bicycle", "Automobile", "Airplane", "Helicopter", "Submarine", "Rocket", "Refrigerator", "Microwave oven", "Washing machine", "Sewing machine", "Typewriter", "Camera", "Phonograph", "Battery", "Solar cell", "Wind turbine", "Elevator", "Zipper", "Velcro", "Ballpoint pen", "Dynamite", "Matches", "Abacus", "Slide rule", "Spectacles", "Anesthesia", "Pacemaker", "3D printing", "Bluetooth", "Wi-Fi"],
        "max_items": 130,
        "decoys": ["Astrolabe", "Transistor", "Spinning jenny"],
    },
    {
        "id": "p-explorers",
        "packId": "pack-history",
        "slug": "explorers-navigators",
        "promptText": "Name a real explorer, navigator, or astronaut",
        "categoryDomain": "History",
        "categoryType": "person",
        "contract": {
            "accepts": "Historical explorers, polar adventurers, navigators, or spacefarers",
            "granularity": "Full name",
            "scope": "Global history",
            "exclusions": "No fictional explorers like Indiana Jones",
            "examples": ["Ibn Battuta", "Zheng He", "Roald Amundsen"],
        },
        "categories": ["Explorers", "Astronauts", "Polar explorers"],
        "titles": ["Christopher Columbus", "Ferdinand Magellan", "Vasco da Gama", "Marco Polo", "Ibn Battuta", "Zheng He", "James Cook", "Roald Amundsen", "Ernest Shackleton", "Robert Falcon Scott", "Edmund Hillary", "Tenzing Norgay", "Reinhold Messner", "Junko Tabei", "Amelia Earhart", "Charles Lindbergh", "Neil Armstrong", "Buzz Aldrin", "Michael Collins", "Yuri Gagarin", "Valentina Tereshkova", "Sally Ride", "Mae Jemison", "Rakesh Sharma", "Sunita Williams", "Kalpana Chawla", "Chris Hadfield", "Leif Erikson", "Erik the Red", "Amerigo Vespucci", "Francis Drake", "Walter Raleigh", "Henry Hudson", "John Cabot", "Bartolomeu Dias", "Hernán Cortés", "Francisco Pizarro", "David Livingstone", "Henry Morton Stanley", "Mary Kingsley", "Gertrude Bell", "Sacagawea", "Meriwether Lewis", "William Clark", "Jacques Cousteau", "Sylvia Earle", "Robert Ballard", "Matthew Henson", "Fridtjof Nansen", "Xuanzang", "Pytheas"],
        "max_items": 140,
        "decoys": ["Ibn Battuta", "Zheng He", "Junko Tabei"],
    },
    {
        "id": "p-philosophers",
        "packId": "pack-history",
        "slug": "philosophers",
        "promptText": "Name a philosopher or major thinker",
        "categoryDomain": "History",
        "categoryType": "person",
        "contract": {
            "accepts": "Historical or modern philosophers across any tradition",
            "granularity": "Full or mononym name",
            "scope": "Global",
            "exclusions": "No fictional wizards",
            "examples": ["Aristotle", "Hypatia", "Nāgārjuna"],
        },
        "categories": ["Ancient Greek philosophers", "Indian philosophers", "Chinese philosophers", "Enlightenment philosophers"],
        "titles": ["Socrates", "Plato", "Aristotle", "Confucius", "Laozi", "Zhuangzi", "Mencius", "Adi Shankara", "Nagarjuna", "Gautama Buddha", "Chanakya", "Thiruvalluvar", "Marcus Aurelius", "Seneca", "Epictetus", "Diogenes", "Hypatia", "Epicurus", "Heraclitus", "Parmenides", "Zeno of Elea", "Augustine of Hippo", "Thomas Aquinas", "Ibn Sina", "Ibn Rushd", "Al-Farabi", "Al-Ghazali", "Maimonides", "Niccolò Machiavelli", "René Descartes", "Baruch Spinoza", "John Locke", "David Hume", "Immanuel Kant", "Jean-Jacques Rousseau", "Voltaire", "Georg Wilhelm Friedrich Hegel", "Arthur Schopenhauer", "Søren Kierkegaard", "Friedrich Nietzsche", "Karl Marx", "John Stuart Mill", "Bertrand Russell", "Ludwig Wittgenstein", "Martin Heidegger", "Jean-Paul Sartre", "Simone de Beauvoir", "Albert Camus", "Hannah Arendt", "Michel Foucault", "Jacques Derrida", "John Rawls", "Martha Nussbaum", "Peter Singer", "Noam Chomsky", "Rabindranath Tagore", "Swami Vivekananda", "Sarvepalli Radhakrishnan"],
        "max_items": 140,
        "decoys": ["Diogenes", "Hypatia", "Nagarjuna"],
    },
    {
        "id": "p-battles",
        "packId": "pack-history",
        "slug": "famous-battles",
        "promptText": "Name a historical battle or siege",
        "categoryDomain": "History",
        "categoryType": "event",
        "contract": {
            "accepts": "Documented military battles, naval engagements, or sieges",
            "granularity": "Battle/siege name",
            "scope": "Global history",
            "exclusions": "No fictional battles like Helm's Deep",
            "examples": ["Battle of Waterloo", "Battle of Midway", "Battle of Red Cliffs"],
        },
        "categories": ["Battles of World War II", "Ancient battles", "Naval battles"],
        "titles": ["Battle of Waterloo", "Battle of Hastings", "Battle of Thermopylae", "Battle of Marathon", "Battle of Salamis", "Battle of Cannae", "Battle of Zama", "Battle of Gaugamela", "Battle of Actium", "Battle of Red Cliffs", "Battle of Agincourt", "Battle of Tours", "Battle of Hattin", "Siege of Constantinople", "Siege of Vienna", "Battle of Lepanto", "Spanish Armada", "Battle of Trafalgar", "Battle of Austerlitz", "Battle of Borodino", "Battle of Gettysburg", "Battle of Antietam", "Battle of the Somme", "Battle of Verdun", "Battle of Jutland", "Battle of Gallipoli", "Battle of Britain", "Battle of Stalingrad", "Battle of Kursk", "Battle of Midway", "Battle of El Alamein", "Normandy landings", "Battle of Iwo Jima", "Battle of Okinawa", "Battle of Guadalcanal", "Battle of Plassey", "First Battle of Panipat", "Battle of Talikota", "Battle of Kalinga", "Battle of Sekigahara", "Battle of Myeongnyang", "Battle of Adwa", "Battle of Tsushima", "Battle of Dien Bien Phu", "Battle of Cajamarca", "Battle of Tenochtitlan"],
        "max_items": 130,
        "decoys": ["Battle of Cannae", "Battle of Red Cliffs", "Battle of Adwa"],
    },
    {
        "id": "p-treaties",
        "packId": "pack-history",
        "slug": "treaties-documents",
        "promptText": "Name a famous historical treaty or document",
        "categoryDomain": "History",
        "categoryType": "document",
        "contract": {
            "accepts": "Historical treaties, charters, constitutions, declarations, or codes",
            "granularity": "Document/treaty name",
            "scope": "Global history",
            "exclusions": "No fictional scrolls",
            "examples": ["Magna Carta", "Peace of Westphalia", "Code of Hammurabi"],
        },
        "categories": ["Peace treaties", "Historic documents"],
        "titles": ["Magna Carta", "Code of Hammurabi", "Rosetta Stone", "Treaty of Versailles", "Peace of Westphalia", "Treaty of Tordesillas", "Treaty of Ghent", "Treaty of Paris (1783)", "Treaty of Nanking", "Treaty of Kanagawa", "Treaty of Brest-Litovsk", "Treaty of Trianon", "Treaty of Waitangi", "Treaty of Guadalupe Hidalgo", "Treaty of Rome", "Maastricht Treaty", "Schengen Agreement", "Kyoto Protocol", "Paris Agreement", "Montreal Protocol", "Geneva Conventions", "Charter of the United Nations", "Universal Declaration of Human Rights", "United States Declaration of Independence", "United States Constitution", "Bill of Rights", "Emancipation Proclamation", "Declaration of the Rights of Man and of the Citizen", "Edict of Nantes", "Edicts of Ashoka", "Cyrus Cylinder", "Domesday Book", "Dead Sea Scrolls", "Twelve Tables", "Corpus Juris Civilis", "Mayflower Compact", "Balfour Declaration", "Good Friday Agreement", "Camp David Accords", "Oslo Accords"],
        "max_items": 110,
        "decoys": ["Peace of Westphalia", "Treaty of Tordesillas", "Cyrus Cylinder"],
    },
    {
        "id": "p-world-religions-festivals",
        "packId": "pack-history",
        "slug": "world-festivals",
        "promptText": "Name a cultural or religious festival",
        "categoryDomain": "Culture",
        "categoryType": "event",
        "contract": {
            "accepts": "Traditional cultural, harvest, seasonal, or religious festivals",
            "granularity": "Festival name",
            "scope": "Global",
            "exclusions": "No music-industry brands like Coachella",
            "examples": ["Diwali", "Songkran", "Inti Raymi"],
        },
        "categories": ["Hindu festivals", "Buddhist festivals", "Cultural festivals"],
        "titles": ["Diwali", "Holi", "Eid al-Fitr", "Eid al-Adha", "Christmas", "Easter", "Hanukkah", "Passover", "Yom Kippur", "Rosh Hashanah", "Chinese New Year", "Mid-Autumn Festival", "Dragon Boat Festival", "Songkran", "Loy Krathong", "Vesak", "Obon", "Hanami", "Gion Matsuri", "Chuseok", "Seollal", "Nowruz", "Carnival", "Day of the Dead", "Mardi Gras", "Oktoberfest", "La Tomatina", "Running of the Bulls", "St. Patrick's Day", "Bastille Day", "Midsummer", "Hogmanay", "Inti Raymi", "Timkat", "Meskel", "Kwanzaa", "Pongal", "Onam", "Navaratri", "Durga Puja", "Ganesh Chaturthi", "Baisakhi", "Ugadi", "Makar Sankranti", "Raksha Bandhan", "Eid-e-Milad", "Ramadan", "Purim", "Sukkot", "Shavuot", "Tết", "Yi Peng", "Kumbh Mela", "Pushkar Fair", "Up Helly Aa", "Burning Man", "Carnival of Venice"],
        "max_items": 130,
        "decoys": ["Songkran", "Nowruz", "Inti Raymi"],
    },

    # --- Pack: Tech & Engineering ---
    {
        "id": "p-operating-systems",
        "packId": "pack-tech",
        "slug": "operating-systems",
        "promptText": "Name an operating system or Linux distro",
        "categoryDomain": "Tech",
        "categoryType": "software",
        "contract": {
            "accepts": "Desktop, mobile, server, retro, or embedded OS / Linux distros",
            "granularity": "OS or distribution name",
            "scope": "Computing history",
            "exclusions": "No web apps or browsers",
            "examples": ["Linux", "FreeBSD", "TempleOS"],
        },
        "categories": ["Linux distributions", "Operating systems", "Mobile operating systems"],
        "titles": ["Windows", "macOS", "Linux", "Ubuntu", "Debian", "Fedora Linux", "Arch Linux", "Gentoo Linux", "NixOS", "Manjaro", "Linux Mint", "Pop!_OS", "Kali Linux", "Red Hat Enterprise Linux", "CentOS", "openSUSE", "Alpine Linux", "Slackware", "Elementary OS", "Zorin OS", "EndeavourOS", "Bazzite", "SteamOS", "Android", "iOS", "iPadOS", "watchOS", "ChromeOS", "HarmonyOS", "FreeBSD", "OpenBSD", "NetBSD", "Solaris", "AIX", "Unix", "MS-DOS", "CP/M", "AmigaOS", "BeOS", "Haiku", "TempleOS", "ReactOS", "Symbian", "BlackBerry OS", "Windows Phone", "KaiOS", "Sailfish OS", "QNX", "VxWorks", "FreeRTOS", "Plan 9", "MINIX", "Tails", "Qubes OS", "Whonix", "Void Linux", "Artix Linux"],
        "max_items": 150,
        "decoys": ["Gentoo Linux", "FreeBSD", "NixOS"],
    },
    {
        "id": "p-databases",
        "packId": "pack-tech",
        "slug": "databases-storage",
        "promptText": "Name a database engine or data store",
        "categoryDomain": "Tech",
        "categoryType": "software",
        "contract": {
            "accepts": "SQL, NoSQL, graph, search, vector, or time-series databases",
            "granularity": "Product name",
            "scope": "Software engineering",
            "exclusions": "No spreadsheets like Excel",
            "examples": ["PostgreSQL", "DuckDB", "SurrealDB"],
        },
        "categories": ["Relational database management systems", "NoSQL databases", "Search engines"],
        "titles": ["PostgreSQL", "MySQL", "MariaDB", "SQLite", "Oracle Database", "Microsoft SQL Server", "IBM Db2", "MongoDB", "Redis", "Valkey", "Cassandra", "ScyllaDB", "DynamoDB", "Firestore", "CouchDB", "Couchbase", "Neo4j", "ArangoDB", "ElasticSearch", "OpenSearch", "Meilisearch", "Typesense", "ClickHouse", "DuckDB", "Snowflake", "BigQuery", "Redshift", "InfluxDB", "TimescaleDB", "Prometheus", "CockroachDB", "TiDB", "Spanner", "Turso", "LibSQL", "Supabase", "PlanetScale", "Etcd", "Memcached", "LMDB", "RocksDB", "LevelDB", "Firebird", "SAP HANA", "Teradata", "Vertica", "Pinot", "Druid", "Milvus", "Qdrant", "Weaviate", "Pinecone", "Chroma", "SurrealDB", "RethinkDB", "RavenDB", "Aerospike", "Riak", "HBase"],
        "max_items": 130,
        "decoys": ["SQLite", "DuckDB", "CockroachDB"],
    },
    {
        "id": "p-file-formats",
        "packId": "pack-tech",
        "slug": "file-formats",
        "promptText": "Name a digital file format or extension",
        "categoryDomain": "Tech",
        "categoryType": "format",
        "contract": {
            "accepts": "Image, video, audio, document, archive, or data file formats",
            "granularity": "Format name or extension",
            "scope": "Computing",
            "exclusions": "No programming languages unless a data format",
            "examples": ["PNG", "FLAC", "AVIF"],
        },
        "categories": ["Image file formats", "Audio file formats", "Video file formats", "Document file formats"],
        "titles": ["JPEG", "PNG", "GIF", "WebP", "AVIF", "SVG", "TIFF", "BMP", "HEIF", "JPEG XL", "ICO", "PDF", "DOCX", "ODT", "RTF", "Markdown", "TeX", "EPUB", "MOBI", "DJVU", "CSV", "TSV", "JSON", "YAML", "TOML", "XML", "Parquet", "Avro", "Protobuf", "MP3", "FLAC", "WAV", "AAC", "Ogg", "Opus", "ALAC", "AIFF", "MIDI", "WMA", "MP4", "WebM", "Matroska", "MOV", "AVI", "MPEG", "ZIP", "Gzip", "Bzip2", "7z", "RAR", "Tar", "Zstandard", "ISO", "WOFF2", "OpenType", "TrueType", "STL", "glTF", "OBJ", "WASM", "EXE", "ELF", "DMG", "APK", "SQLite"],
        "max_items": 120,
        "decoys": ["FLAC", "AVIF", "Matroska"],
    },
    {
        "id": "p-algorithms",
        "packId": "pack-tech",
        "slug": "algorithms-data-structures",
        "promptText": "Name a computer science algorithm or data structure",
        "categoryDomain": "Tech",
        "categoryType": "concept",
        "contract": {
            "accepts": "Named algorithms, sorting/graph methods, or data structures",
            "granularity": "Standard CS name",
            "scope": "Computer science",
            "exclusions": "No marketing buzzwords",
            "examples": ["Quicksort", "Bloom filter", "Dijkstra's algorithm"],
        },
        "categories": ["Sorting algorithms", "Graph algorithms", "Data structures"],
        "titles": ["Quicksort", "Merge sort", "Bubble sort", "Insertion sort", "Selection sort", "Heapsort", "Radix sort", "Counting sort", "Timsort", "Shellsort", "Binary search", "Linear search", "Breadth-first search", "Depth-first search", "Dijkstra's algorithm", "A* search algorithm", "Bellman–Ford algorithm", "Floyd–Warshall algorithm", "Kruskal's algorithm", "Prim's algorithm", "Tarjan's strongly connected components algorithm", "Fast Fourier transform", "RSA", "SHA-256", "AES", "Diffie–Hellman key exchange", "K-means clustering", "Gradient descent", "Backpropagation", "Dynamic programming", "Hash table", "Linked list", "Stack", "Queue", "Binary tree", "Binary search tree", "AVL tree", "Red–black tree", "B-tree", "Trie", "Heap", "Priority queue", "Bloom filter", "HyperLogLog", "Skip list", "Fenwick tree", "Segment tree", "Disjoint-set data structure", "Suffix tree", "Suffix array", "Rope (data structure)", "Merkle tree", "Quadtree", "Octree", "K-d tree", "LRU cache"],
        "max_items": 130,
        "decoys": ["Timsort", "Bloom filter", "Red–black tree"],
    },
    {
        "id": "p-aircraft",
        "packId": "pack-tech",
        "slug": "aircraft-models",
        "promptText": "Name an aircraft model or type",
        "categoryDomain": "Tech",
        "categoryType": "vehicle",
        "contract": {
            "accepts": "Commercial jets, historic planes, helicopters, or military aircraft",
            "granularity": "Aircraft name/model",
            "scope": "Aviation history",
            "exclusions": "No sci-fi spacecraft",
            "examples": ["Boeing 747", "Concorde", "Wright Flyer"],
        },
        "categories": ["Airliners", "Superheavy transport aircraft"],
        "titles": ["Boeing 747", "Boeing 737", "Boeing 777", "Boeing 787 Dreamliner", "Airbus A320", "Airbus A330", "Airbus A350", "Airbus A380", "Concorde", "Tupolev Tu-144", "Wright Flyer", "Spirit of St. Louis", "Cessna 172", "Piper Cub", "DC-3", "Lockheed Constellation", "Embraer E-Jet", "Bombardier CRJ", "ATR 72", "Antonov An-225 Mriya", "Lockheed SR-71 Blackbird", "Lockheed U-2", "F-16 Fighting Falcon", "F-22 Raptor", "F-35 Lightning II", "F-14 Tomcat", "F-15 Eagle", "B-2 Spirit", "B-52 Stratofortress", "Supermarine Spitfire", "P-51 Mustang", "Messerschmitt Bf 109", "Mitsubishi A6M Zero", "Sopwith Camel", "Black Hawk", "AH-64 Apache", "CH-47 Chinook", "V-22 Osprey", "Harrier Jump Jet", "A-10 Thunderbolt II", "De Havilland Comet", "Fokker Dr.I", "Gloster Meteor", "X-15", "Bell X-1", "Hindenburg", "Graf Zeppelin", "Gulfstream G650"],
        "max_items": 120,
        "decoys": ["Concorde", "Lockheed SR-71 Blackbird", "Antonov An-225 Mriya"],
    },
    {
        "id": "p-bridges",
        "packId": "pack-tech",
        "slug": "famous-bridges",
        "promptText": "Name a famous bridge",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Notable real bridges, viaducts, and aqueducts worldwide",
            "granularity": "Bridge name",
            "scope": "Global",
            "exclusions": "No card game 'bridge'",
            "examples": ["Golden Gate Bridge", "Millau Viaduct", "Ponte Vecchio"],
        },
        "categories": ["Suspension bridges", "Arch bridges", "Cable-stayed bridges"],
        "titles": ["Golden Gate Bridge", "Brooklyn Bridge", "Tower Bridge", "London Bridge", "Sydney Harbour Bridge", "Akashi Kaikyo Bridge", "Millau Viaduct", "Ponte Vecchio", "Rialto Bridge", "Charles Bridge", "Chain Bridge", "Pont du Gard", "Bosphorus Bridge", "Forth Bridge", "Clifton Suspension Bridge", "Vasco da Gama Bridge", "Øresund Bridge", "Verrazzano-Narrows Bridge", "George Washington Bridge", "Mackinac Bridge", "Bixby Creek Bridge", "Sunshine Skyway Bridge", "Bandra–Worli Sea Link", "Howrah Bridge", "Pamban Bridge", "Chenab Rail Bridge", "Danyang–Kunshan Grand Bridge", "Hong Kong–Zhuhai–Macau Bridge", "Helix Bridge", "Kintai Bridge", "Seto Ohashi", "Capilano Suspension Bridge", "Confederation Bridge", "Vasco da Gama", "Humber Bridge", "Storebælt", "Tower Bridge London", "Manhattan Bridge", "Puente Nuevo", "Stari Most", "Rakov Škocjan", "Pont Neuf", "Pont Alexandre III", "Glenfinnan Viaduct", "Landwasser Viaduct", "Si-o-se-pol"],
        "max_items": 110,
        "decoys": ["Millau Viaduct", "Pont du Gard", "Chenab Rail Bridge"],
    },

    # --- Pack: Sports & Athletics ---
    {
        "id": "p-winter-sports",
        "packId": "pack-sports",
        "slug": "winter-sports",
        "promptText": "Name a winter sport or ice/snow discipline",
        "categoryDomain": "Sports",
        "categoryType": "sport",
        "contract": {
            "accepts": "Ice, snow, and Winter Olympic / recreational winter sports",
            "granularity": "Sport name",
            "scope": "Global",
            "exclusions": "No purely summer sports like beach volleyball",
            "examples": ["Curling", "Biathlon", "Skeleton"],
        },
        "categories": ["Winter sports", "Ice skating", "Skiing"],
        "titles": ["Alpine skiing", "Cross-country skiing", "Ski jumping", "Nordic combined", "Freestyle skiing", "Biathlon", "Snowboarding", "Figure skating", "Speed skating", "Short-track speed skating", "Ice hockey", "Curling", "Bobsleigh", "Luge", "Skeleton (sport)", "Bandy", "Ringette", "Broomball", "Ice climbing", "Ski mountaineering", "Telemark skiing", "Moguls", "Slopestyle", "Halfpipe", "Downhill", "Slalom", "Giant slalom", "Super-G", "Synchronized skating", "Ice dance", "Ice yachting", "Snowkiting", "Dog sledding", "Skijoring", "Snowshoeing", "Ice fishing", "Ice cross downhill"],
        "max_items": 100,
        "decoys": ["Biathlon", "Curling", "Bandy"],
    },
    {
        "id": "p-water-sports",
        "packId": "pack-sports",
        "slug": "water-sports",
        "promptText": "Name a water sport",
        "categoryDomain": "Sports",
        "categoryType": "sport",
        "contract": {
            "accepts": "Pool, river, lake, and ocean sports",
            "granularity": "Sport name",
            "scope": "Global",
            "exclusions": "No winter ice sports",
            "examples": ["Surfing", "Water polo", "Octopush"],
        },
        "categories": ["Water sports", "Aquatic sports", "Sailing"],
        "titles": ["Swimming", "Diving", "Artistic swimming", "Water polo", "Surfing", "Bodyboarding", "Windsurfing", "Kitesurfing", "Wakeboarding", "Water skiing", "Paddleboarding", "Rowing", "Canoeing", "Kayaking", "Whitewater kayaking", "Rafting", "Dragon boat", "Outrigger canoe", "Sailing", "Yachting", "Scuba diving", "Freediving", "Snorkeling", "Underwater hockey", "Underwater rugby", "Open water swimming", "Cliff diving", "Skimboarding", "Wakesurfing", "Hydrofoiling", "Wing foiling", "Jet skiing", "Flyboarding", "Parasailing", "Coasteering", "Canyoning", "Finswimming", "Barefoot skiing", "River surfing"],
        "max_items": 100,
        "decoys": ["Water polo", "Freediving", "Underwater hockey"],
    },
    {
        "id": "p-football-clubs",
        "packId": "pack-sports",
        "slug": "football-clubs",
        "promptText": "Name a professional football / soccer club",
        "categoryDomain": "Sports",
        "categoryType": "team",
        "contract": {
            "accepts": "Real association football clubs past or present",
            "granularity": "Club name",
            "scope": "Global",
            "exclusions": "No national teams like Brazil or Spain",
            "examples": ["FC Barcelona", "Boca Juniors", "Bodø/Glimt"],
        },
        "categories": ["Premier League clubs", "La Liga clubs", "Serie A clubs", "Bundesliga clubs"],
        "titles": ["Real Madrid", "FC Barcelona", "Manchester United", "Liverpool F.C.", "Arsenal F.C.", "Chelsea F.C.", "Manchester City F.C.", "Tottenham Hotspur F.C.", "Bayern Munich", "Borussia Dortmund", "Juventus", "AC Milan", "Inter Milan", "Paris Saint-Germain", "Ajax", "Benfica", "FC Porto", "Celtic F.C.", "Rangers F.C.", "Boca Juniors", "River Plate", "Flamengo", "Santos FC", "Palmeiras", "Corinthians", "São Paulo FC", "Peñarol", "Club América", "Al Ahly", "Raja CA", "Mamelodi Sundowns", "Al-Hilal", "Urawa Red Diamonds", "Mohun Bagan", "East Bengal", "Athletic Bilbao", "Atlético Madrid", "Sevilla FC", "Valencia CF", "AS Roma", "Napoli", "Lazio", "Fiorentina", "Bayer Leverkusen", "RB Leipzig", "Eintracht Frankfurt", "Olympique de Marseille", "Olympique Lyonnais", "AS Monaco", "PSV Eindhoven", "Feyenoord", "Sporting CP", "Galatasaray", "Fenerbahçe", "Beşiktaş", "Red Star Belgrade", "Shakhtar Donetsk", "Aston Villa", "Newcastle United", "Everton F.C.", "Leeds United", "Nottingham Forest", "Wrexham A.F.C.", "Inter Miami CF", "LA Galaxy", "Bodø/Glimt"],
        "max_items": 170,
        "decoys": ["Ajax", "Boca Juniors", "Bodø/Glimt"],
    },
    {
        "id": "p-chess-openings",
        "packId": "pack-sports",
        "slug": "chess-openings",
        "promptText": "Name a chess opening",
        "categoryDomain": "Games",
        "categoryType": "concept",
        "contract": {
            "accepts": "Standard named chess openings, defenses, or gambits",
            "granularity": "Opening/defense name",
            "scope": "Chess",
            "exclusions": "No checkmate patterns or pieces alone",
            "examples": ["Sicilian Defence", "Queen's Gambit", "Bongcloud Attack"],
        },
        "categories": ["Chess openings"],
        "titles": ["Sicilian Defence", "French Defence", "Caro–Kann Defence", "Scandinavian Defense", "Pirc Defence", "Alekhine's Defence", "Ruy Lopez", "Italian Game", "Scotch Game", "Four Knights Game", "Vienna Game", "King's Gambit", "Petrov's Defence", "Philidor Defence", "London System", "Queen's Gambit", "Queen's Gambit Declined", "Queen's Gambit Accepted", "Slav Defense", "Semi-Slav Defense", "King's Indian Defence", "Nimzo-Indian Defence", "Queen's Indian Defence", "Grünfeld Defence", "Benoni Defense", "Dutch Defence", "English Opening", "Réti Opening", "Catalan Opening", "King's Indian Attack", "Bird's Opening", "Evans Gambit", "Danish Gambit", "Stafford Gambit", "Smith–Morra Gambit", "Budapest Gambit", "Benko Gambit", "Albin Countergambit", "Najdorf Variation", "Dragon Variation", "Bongcloud Attack", "Fried Liver Attack", "Giuoco Piano", "Trompowsky Attack", "Jobava London", "Colle System", "Torre Attack", "Ponziani Opening"],
        "max_items": 120,
        "decoys": ["Caro–Kann Defence", "London System", "Evans Gambit"],
    },
    {
        "id": "p-card-games",
        "packId": "pack-sports",
        "slug": "card-games",
        "promptText": "Name a card game",
        "categoryDomain": "Games",
        "categoryType": "game",
        "contract": {
            "accepts": "Traditional playing-card games or published card games",
            "granularity": "Game name",
            "scope": "Global",
            "exclusions": "No board-only games like Chess",
            "examples": ["Poker", "Contract bridge", "Hanabi"],
        },
        "categories": ["Card games", "Trick-taking games", "Shedding-type card games"],
        "titles": ["Poker", "Texas hold'em", "Blackjack", "Contract bridge", "Hearts", "Spades", "Euchre", "Whist", "Pinochle", "Skat", "Rummy", "Gin rummy", "Canasta", "Cribbage", "Go Fish", "Old Maid", "Crazy Eights", "Uno", "Phase 10", "Skip-Bo", "War (card game)", "Slapjack", "Solitaire", "Klondike", "Spider solitaire", "FreeCell", "Speed", "Egyptian Ratscrew", "BS", "Spoons", "President", "Big Two", "Dou Dizhu", "Durak", "Belote", "Tarot", "Briscola", "Scopa", "Truco", "Baccarat", "Pai gow", "Teen Patti", "Rummy 500", "Oh Hell", "Ninety-Nine", "Set", "Sushi Go!", "Exploding Kittens", "Hanabi", "Love Letter", "Coup", "The Mind", "Magic: The Gathering", "Pokémon Trading Card Game", "Yu-Gi-Oh!", "Slay the Spire", "Balatro", "Dobble", "Cards Against Humanity", "Gloomhaven"],
        "max_items": 130,
        "decoys": ["Cribbage", "Durak", "Hanabi"],
    },
    {
        "id": "p-stadiums",
        "packId": "pack-sports",
        "slug": "iconic-stadiums",
        "promptText": "Name a famous sports stadium or arena",
        "categoryDomain": "Sports",
        "categoryType": "place",
        "contract": {
            "accepts": "Major real stadiums, ballparks, circuits, or arenas worldwide",
            "granularity": "Venue name",
            "scope": "Global",
            "exclusions": "No city names alone",
            "examples": ["Wembley Stadium", "Melbourne Cricket Ground", "Eden Gardens"],
        },
        "categories": ["Football venues", "Cricket grounds"],
        "titles": ["Wembley Stadium", "Old Trafford", "Anfield", "Camp Nou", "Santiago Bernabéu Stadium", "San Siro", "Allianz Arena", "Signal Iduna Park", "Maracanã", "La Bombonera", "Estadio Azteca", "Melbourne Cricket Ground", "Lord's", "Eden Gardens", "Narendra Modi Stadium", "Wankhede Stadium", "M. Chinnaswamy Stadium", "Fenway Park", "Wrigley Field", "Yankee Stadium", "Madison Square Garden", "Staples Center", "Lambeau Field", "Rose Bowl", "Wimbledon", "Roland-Garros", "Flushing Meadows", "Stade de France", "Johan Cruyff Arena", "Celtic Park", "Ibrox Stadium", "Estádio da Luz", "Monumental", "Bird's Nest", "Tokyo Dome", "Seoul World Cup Stadium", "Silverstone", "Monza", "Spa-Francorchamps", "Suzuka", "Circuit de Monaco", "Indianapolis Motor Speedway", "Nürburgring", "O2 Arena", "Tottenham Hotspur Stadium", "Emirates Stadium", "All England Club"],
        "max_items": 120,
        "decoys": ["Eden Gardens", "La Bombonera", "Signal Iduna Park"],
    },

    # --- Pack: Film, Lit & Pop ---
    {
        "id": "p-mythical-creatures",
        "packId": "pack-screen",
        "slug": "mythical-creatures",
        "promptText": "Name a mythical or folklore creature",
        "categoryDomain": "Mythology",
        "categoryType": "entity",
        "contract": {
            "accepts": "Creatures from world mythology, folklore, and legend",
            "granularity": "Creature type name",
            "scope": "Global folklore",
            "exclusions": "No real animals like tigers or platypus",
            "examples": ["Phoenix", "Kitsune", "Qilin"],
        },
        "categories": ["Legendary creatures", "Japanese legendary creatures", "Greek legendary creatures"],
        "titles": ["Dragon", "Phoenix", "Unicorn", "Griffin", "Pegasus", "Centaur", "Minotaur", "Cyclops", "Medusa", "Gorgon", "Hydra", "Chimera", "Cerberus", "Sphinx", "Manticore", "Basilisk", "Kraken", "Leviathan", "Behemoth", "Mermaid", "Siren", "Selkie", "Kelpie", "Banshee", "Leprechaun", "Fairy", "Elf", "Dwarf", "Goblin", "Troll", "Ogre", "Vampire", "Werewolf", "Zombie", "Golem", "Djinn", "Ifrit", "Roc", "Simurgh", "Garuda", "Naga", "Rakshasa", "Yaksha", "Kitsune", "Tengu", "Kappa", "Oni", "Tanuki", "Qilin", "Fenghuang", "Jiangshi", "Gumiho", "Anansi", "Thunderbird", "Wendigo", "Chupacabra", "Yeti", "Sasquatch", "Loch Ness Monster", "Mothman", "Valkyrie", "Draugr", "Jörmungandr", "Fenrir", "Cockatrice", "Hippogriff", "Harpy", "Lamia", "Babayaga", "Leshy", "Rusalka", "Huldra", "Aswang", "Tikbalang"],
        "max_items": 160,
        "decoys": ["Griffin", "Kitsune", "Qilin"],
    },
    {
        "id": "p-video-games",
        "packId": "pack-screen",
        "slug": "classic-video-games",
        "promptText": "Name a video game",
        "categoryDomain": "Games",
        "categoryType": "work",
        "contract": {
            "accepts": "Published video games across console, PC, arcade, or mobile",
            "granularity": "Game title",
            "scope": "Global gaming history",
            "exclusions": "No consoles alone like PlayStation",
            "examples": ["Tetris", "Outer Wilds", "Disco Elysium"],
        },
        "categories": ["Best-selling video games", "Indie video games"],
        "titles": ["Minecraft", "Tetris", "Grand Theft Auto V", "Wii Sports", "Mario Kart 8", "Red Dead Redemption 2", "The Witcher 3: Wild Hunt", "Elden Ring", "Dark Souls", "Bloodborne", "Sekiro", "The Legend of Zelda: Breath of the Wild", "Ocarina of Time", "Super Mario Bros.", "Super Mario 64", "Pokémon Red and Blue", "Counter-Strike", "Half-Life 2", "Portal 2", "Team Fortress 2", "Dota 2", "League of Legends", "Valorant", "Overwatch", "Fortnite", "Apex Legends", "Call of Duty", "Halo: Combat Evolved", "Doom", "Quake", "Pac-Man", "Space Invaders", "Street Fighter II", "Tekken", "Mortal Kombat", "Super Smash Bros. Melee", "Sonic the Hedgehog", "Hollow Knight", "Celeste", "Stardew Valley", "Terraria", "Undertale", "Hades", "Disco Elysium", "Outer Wilds", "Baldur's Gate 3", "Cyberpunk 2077", "Skyrim", "Fallout: New Vegas", "Mass Effect 2", "Chrono Trigger", "Final Fantasy VII", "Persona 5", "Metal Gear Solid", "Resident Evil 4", "Silent Hill 2", "BioShock", "Shadow of the Colossus", "Journey", "Baba Is You", "Subnautica", "Slay the Spire", "Factorio", "RimWorld", "Civilization VI", "Age of Empires II", "StarCraft", "World of Warcraft", "Among Us", "Rocket League", "Angry Birds", "Clash Royale", "Genshin Impact"],
        "max_items": 160,
        "decoys": ["Hollow Knight", "Outer Wilds", "Disco Elysium"],
    },
    {
        "id": "p-literary-genres",
        "packId": "pack-screen",
        "slug": "literary-genres",
        "promptText": "Name a literary or film genre / subgenre",
        "categoryDomain": "Arts & Music",
        "categoryType": "genre",
        "contract": {
            "accepts": "Recognized fiction, non-fiction, film, or poetry genres/subgenres",
            "granularity": "Genre name",
            "scope": "Global",
            "exclusions": "No single movie titles",
            "examples": ["Cyberpunk", "Solarpunk", "Epistolary novel"],
        },
        "categories": ["Literary genres", "Film genres", "Science fiction genres"],
        "titles": ["Science fiction", "Fantasy", "High fantasy", "Urban fantasy", "Dark fantasy", "Cyberpunk", "Steampunk", "Dieselpunk", "Solarpunk", "Space opera", "Hard science fiction", "Dystopian fiction", "Utopian fiction", "Horror", "Gothic fiction", "Cosmic horror", "Folk horror", "Psychological thriller", "Mystery", "Detective fiction", "Cozy mystery", "Noir", "Neo-noir", "Espionage fiction", "Romance", "Historical fiction", "Alternate history", "Western", "Spaghetti Western", "Magical realism", "Surrealism", "Absurdism", "Bildungsroman", "Epistolary novel", "Picaresque novel", "Satire", "Parody", "Tragedy", "Comedy", "Rom-com", "Slapstick", "Melodrama", "Documentary", "Mockumentary", "Biography", "Autobiography", "Memoir", "Essay", "True crime", "Adventure", "Swashbuckler", "Heist film", "Kaiju", "Mecha", "Isekai", "Wuxia", "Xianxia", "Slice of life", "LitRPG", "Cli-fi", "New Weird", "Afrofuturism", "Haiku", "Sonnet", "Limerick", "Epic poetry"],
        "max_items": 130,
        "decoys": ["Cyberpunk", "Magical realism", "Solarpunk"],
    },
    {
        "id": "p-classical-composers",
        "packId": "pack-screen",
        "slug": "classical-composers",
        "promptText": "Name a classical composer",
        "categoryDomain": "Arts & Music",
        "categoryType": "person",
        "contract": {
            "accepts": "Western or global classical/orchestral composers",
            "granularity": "Full name or surname",
            "scope": "Global music history",
            "exclusions": "No modern pop bands",
            "examples": ["Ludwig van Beethoven", "Hildegard of Bingen", "Maurice Ravel"],
        },
        "categories": ["Baroque composers", "Romantic composers", "Classical-era composers"],
        "titles": ["Ludwig van Beethoven", "Wolfgang Amadeus Mozart", "Johann Sebastian Bach", "Frédéric Chopin", "Pyotr Ilyich Tchaikovsky", "Antonio Vivaldi", "Johannes Brahms", "Franz Schubert", "Claude Debussy", "Maurice Ravel", "Sergei Rachmaninoff", "Franz Liszt", "Richard Wagner", "Giuseppe Verdi", "Giacomo Puccini", "Igor Stravinsky", "Dmitri Shostakovich", "Sergei Prokofiev", "Gustav Mahler", "Antonín Dvořák", "Felix Mendelssohn", "Robert Schumann", "Clara Schumann", "George Frideric Handel", "Joseph Haydn", "Edvard Grieg", "Jean Sibelius", "Béla Bartók", "Aaron Copland", "George Gershwin", "Erik Satie", "Camille Saint-Saëns", "Gabriel Fauré", "Hector Berlioz", "Modest Mussorgsky", "Nikolai Rimsky-Korsakov", "Niccolò Paganini", "Gioachino Rossini", "Henry Purcell", "Claudio Monteverdi", "Hildegard of Bingen", "Fanny Mendelssohn", "Lili Boulanger", "Florence Price", "Arvo Pärt", "Philip Glass", "Steve Reich", "John Adams", "Joe Hisaishi", "Ennio Morricone", "John Williams", "Hans Zimmer", "Astor Piazzolla", "Heitor Villa-Lobos", "Tōru Takemitsu"],
        "max_items": 140,
        "decoys": ["Maurice Ravel", "Erik Satie", "Hildegard of Bingen"],
    },
    {
        "id": "p-dance-styles",
        "packId": "pack-screen",
        "slug": "dance-styles",
        "promptText": "Name a dance style",
        "categoryDomain": "Arts & Music",
        "categoryType": "art",
        "contract": {
            "accepts": "Classical, social, folk, street, and ceremonial dances worldwide",
            "granularity": "Dance name",
            "scope": "Global",
            "exclusions": "No music-only genres unless also a dance",
            "examples": ["Ballet", "Bharatanatyam", "Kathakali"],
        },
        "categories": ["Dances", "Folk dances", "Indian classical dances", "Street dance"],
        "titles": ["Ballet", "Contemporary dance", "Modern dance", "Jazz dance", "Tap dance", "Ballroom dance", "Waltz", "Viennese waltz", "Tango", "Foxtrot", "Quickstep", "Salsa", "Bachata", "Merengue", "Cha-cha-cha", "Rumba", "Samba", "Paso doble", "Jive", "Swing", "Lindy Hop", "Charleston", "Boogie-woogie", "Hip-hop dance", "Breakdancing", "Popping", "Locking", "Krumping", "Voguing", "Waacking", "Shuffle", "Flamenco", "Irish stepdance", "Polka", "Mazurka", "Csárdás", "Tarantella", "Fandango", "Capoeira", "Bharatanatyam", "Kathak", "Kathakali", "Odissi", "Kuchipudi", "Manipuri", "Mohiniyattam", "Bhangra", "Garba", "Ghoomar", "Belly dance", "Dabke", "Haka", "Hula", "Tinikling", "Lion dance", "Kabuki", "Noh", "Butoh", "Cossack dance", "Sirtaki", "Kolo", "Clogging", "Square dance", "Contra dance", "Line dance", "Zouk", "Kizomba", "Forró", "Cumbia", "Mambo", "Bolero", "Hustle", "Twist", "Disco", "Kathak"],
        "max_items": 150,
        "decoys": ["Bharatanatyam", "Lindy Hop", "Butoh"],
    },
    {
        "id": "p-shakespeare",
        "packId": "pack-screen",
        "slug": "shakespeare-plays",
        "promptText": "Name a William Shakespeare play",
        "categoryDomain": "Arts & Music",
        "categoryType": "work",
        "contract": {
            "accepts": "Any play attributed to William Shakespeare",
            "granularity": "Play title",
            "scope": "English Renaissance drama",
            "exclusions": "No sonnets or non-Shakespeare plays",
            "examples": ["Hamlet", "Coriolanus", "Cymbeline"],
        },
        "categories": ["Plays by William Shakespeare"],
        "titles": ["Hamlet", "Macbeth", "Othello", "King Lear", "Romeo and Juliet", "A Midsummer Night's Dream", "The Tempest", "Twelfth Night", "Much Ado About Nothing", "As You Like It", "The Merchant of Venice", "Julius Caesar", "Antony and Cleopatra", "Coriolanus", "Titus Andronicus", "Timon of Athens", "Troilus and Cressida", "Measure for Measure", "All's Well That Ends Well", "The Winter's Tale", "Cymbeline", "Pericles, Prince of Tyre", "The Comedy of Errors", "The Taming of the Shrew", "The Two Gentlemen of Verona", "Love's Labour's Lost", "The Merry Wives of Windsor", "Richard III", "Richard II", "Henry IV, Part 1", "Henry IV, Part 2", "Henry V", "Henry VI, Part 1", "Henry VIII", "King John", "Two Noble Kinsmen"],
        "max_items": 50,
        "decoys": ["The Tempest", "Coriolanus", "Cymbeline"],
    },

    # --- Pack: Craft & Design ---
    {
        "id": "p-colors-pigments",
        "packId": "pack-everyday",
        "slug": "colors-and-pigments",
        "promptText": "Name a color shade or pigment",
        "categoryDomain": "Design",
        "categoryType": "color",
        "contract": {
            "accepts": "Named colors, hues, dyes, and historical pigments",
            "granularity": "Color/pigment name",
            "scope": "Global",
            "exclusions": "No hex codes like #ff0000",
            "examples": ["Vermilion", "Chartreuse", "Phthalo blue"],
        },
        "categories": ["Shades of blue", "Shades of red", "Shades of green", "Shades of yellow", "Pigments"],
        "titles": ["Crimson", "Scarlet", "Vermilion", "Carmine", "Burgundy", "Maroon", "Coral", "Salmon", "Magenta", "Fuchsia", "Cerise", "Rose", "Amber", "Ochre", "Saffron", "Chartreuse", "Gold", "Mustard", "Lemon", "Canary", "Emerald", "Jade", "Viridian", "Malachite", "Celadon", "Sage", "Olive", "Mint", "Teal", "Turquoise", "Cyan", "Cerulean", "Azure", "Cobalt", "Ultramarine", "Indigo", "Sapphire", "Prussian blue", "Navy blue", "Periwinkle", "Lavender", "Lilac", "Violet", "Amethyst", "Mauve", "Plum", "Aubergine", "Byzantium", "Tyrian purple", "Sepia", "Sienna", "Umber", "Terracotta", "Mahogany", "Chestnut", "Beige", "Ecru", "Ivory", "Alabaster", "Taupe", "Charcoal", "Slate", "Onyx", "Vantablack", "Gamboge", "Coquelicot", "Sarcoline", "Smaragdine", "Glaucous"],
        "max_items": 160,
        "decoys": ["Chartreuse", "Vermilion", "Tyrian purple"],
    },
    {
        "id": "p-architecture",
        "packId": "pack-everyday",
        "slug": "architectural-styles",
        "promptText": "Name an architectural style",
        "categoryDomain": "Design",
        "categoryType": "style",
        "contract": {
            "accepts": "Historical, vernacular, or modern architectural movements",
            "granularity": "Style name",
            "scope": "Global",
            "exclusions": "No single building names",
            "examples": ["Gothic architecture", "Brutalism", "Dravidian architecture"],
        },
        "categories": ["Architectural styles"],
        "titles": ["Gothic architecture", "Baroque architecture", "Renaissance architecture", "Neoclassical architecture", "Art Deco", "Art Nouveau", "Bauhaus", "Brutalist architecture", "Modern architecture", "Postmodern architecture", "Deconstructivism", "High-tech architecture", "Minimalism", "Biophilic design", "Mid-century modern", "Victorian architecture", "Edwardian architecture", "Georgian architecture", "Tudor architecture", "Romanesque architecture", "Byzantine architecture", "Islamic architecture", "Moorish architecture", "Mughal architecture", "Dravidian architecture", "Nagara architecture", "Indo-Saracenic architecture", "Rococo", "Beaux-Arts architecture", "Prairie School", "Craftsman", "Mediterranean Revival", "Spanish Colonial", "Greek Revival", "Streamline Moderne", "Googie architecture", "Metabolism", "Alpine chalet", "Japanese architecture", "Nordic Classicism", "Parametricism", "Vernacular architecture", "Palladian architecture"],
        "max_items": 130,
        "decoys": ["Brutalist architecture", "Dravidian architecture", "Art Deco"],
    },
    {
        "id": "p-typefaces",
        "packId": "pack-everyday",
        "slug": "typefaces-fonts",
        "promptText": "Name a typeface or font",
        "categoryDomain": "Design",
        "categoryType": "design",
        "contract": {
            "accepts": "Digital, print, serif, sans-serif, monospace, or display typefaces",
            "granularity": "Font family name",
            "scope": "Typography",
            "exclusions": "No font formats like TTF/WOFF2",
            "examples": ["Helvetica", "Garamond", "Inter"],
        },
        "categories": ["Serif typefaces", "Sans-serif typefaces", "Monospaced typefaces"],
        "titles": ["Helvetica", "Arial", "Times New Roman", "Garamond", "Futura", "Baskerville", "Bodoni", "Didot", "Caslon", "Palatino", "Georgia", "Verdana", "Tahoma", "Trebuchet MS", "Comic Sans", "Papyrus", "Courier New", "Calibri", "Cambria", "Roboto", "Open Sans", "Lato", "Montserrat", "Inter", "Poppins", "Playfair Display", "Merriweather", "Source Sans", "IBM Plex", "JetBrains Mono", "Fira Code", "Consolas", "Monaco", "Menlo", "Inconsolata", "Ubuntu", "Gill Sans", "Frutiger", "Univers", "Akzidenz-Grotesk", "Optima", "Avenir", "Proxima Nova", "Gotham", "Impact", "Brush Script", "Lobster", "Cooper Black", "Clarendon", "Rockwell", "Century Gothic", "Franklin Gothic", "Din", "Sabon", "Minion", "Myriad", "Bierstadt", "Segoe UI", "San Francisco", "Noto"],
        "max_items": 120,
        "decoys": ["Garamond", "Futura", "Akzidenz-Grotesk"],
    },
    {
        "id": "p-tools",
        "packId": "pack-everyday",
        "slug": "hand-tools",
        "promptText": "Name a hand tool or workshop tool",
        "categoryDomain": "Design",
        "categoryType": "tool",
        "contract": {
            "accepts": "Carpentry, masonry, metalworking, or general hardware tools",
            "granularity": "Tool name",
            "scope": "Global",
            "exclusions": "No software tools like Photoshop",
            "examples": ["Hammer", "Spokeshave", "Awl"],
        },
        "categories": ["Hand tools", "Woodworking tools"],
        "titles": ["Hammer", "Claw hammer", "Mallet", "Sledgehammer", "Screwdriver", "Wrench", "Torque wrench", "Allen key", "Pliers", "Needle-nose pliers", "Wire stripper", "Vise", "Clamp", "C-clamp", "Hand saw", "Hacksaw", "Coping saw", "Jigsaw", "Circular saw", "Miter saw", "Chisel", "Plane (tool)", "Spokeshave", "Rasp", "File (tool)", "Awl", "Gimlet", "Drill", "Lathe", "Router", "Angle grinder", "Belt sander", "Soldering iron", "Multimeter", "Caliper", "Micrometer", "Tape measure", "Spirit level", "Plumb bob", "Square", "Protractor", "Trowel", "Putty knife", "Crowbar", "Hatchet", "Adze", "Froe", "Drawknife", "Utility knife", "Shears", "Bolt cutter", "Riveter", "Staple gun", "Caulking gun", "Pipe wrench", "Tap and die", "Anvil", "Tongs", "Bellows", "Center punch"],
        "max_items": 140,
        "decoys": ["Spokeshave", "Drawknife", "Adze"],
    },
    {
        "id": "p-knots",
        "packId": "pack-everyday",
        "slug": "knots",
        "promptText": "Name a knot",
        "categoryDomain": "Design",
        "categoryType": "craft",
        "contract": {
            "accepts": "Sailing, climbing, decorative, scouting, or necktie knots",
            "granularity": "Knot name",
            "scope": "Global",
            "exclusions": "No nautical speed unit only unless referencing the knot",
            "examples": ["Bowline", "Clove hitch", "Alpine butterfly"],
        },
        "categories": ["Knots", "Hitches", "Bends (knots)", "Loop knots"],
        "titles": ["Square knot", "Bowline", "Clove hitch", "Figure-eight knot", "Half hitch", "Two half-hitches", "Taut-line hitch", "Timber hitch", "Slip knot", "Granny knot", "Sheet bend", "Double fisherman's knot", "Zeppelin bend", "Carrick bend", "Alpine butterfly loop", "Prusik", "Klemheist knot", "Munter hitch", "Trucker's hitch", "Rolling hitch", "Bowline on a bight", "Water knot", "Overhand knot", "Stopper knot", "Stevedore knot", "Monkey's fist", "Turk's head knot", "Windsor knot", "Half-Windsor", "Four-in-hand knot", "Bow tie", "Shoelace knot", "Surgeon's knot", "Palomar knot", "Uni knot", "Improved clinch knot", "Blood knot", "Hangman's noose", "Lark's head", "Constrictor knot", "Round turn and two half hitches", "Double dragon loop", "Siberian hitch", "Marlinespike hitch", "Pile hitch"],
        "max_items": 110,
        "decoys": ["Bowline", "Prusik", "Zeppelin bend"],
    },
    {
        "id": "p-hats",
        "packId": "pack-everyday",
        "slug": "hats-headwear",
        "promptText": "Name a style of hat or headwear",
        "categoryDomain": "Design",
        "categoryType": "garment",
        "contract": {
            "accepts": "Traditional, formal, military, work, or fashion headwear worldwide",
            "granularity": "Hat/headwear name",
            "scope": "Global",
            "exclusions": "No shoes or jackets",
            "examples": ["Fedora", "Keffiyeh", "Ushanka"],
        },
        "categories": ["Hats", "Headgear"],
        "titles": ["Baseball cap", "Beanie", "Fedora", "Trilby", "Bowler hat", "Top hat", "Panama hat", "Sun hat", "Bucket hat", "Beret", "Flat cap", "Newsboy cap", "Boater", "Cloche hat", "Pork pie hat", "Cowboy hat", "Sombrero", "Deerstalker", "Tam o' shanter", "Balaclava", "Ushanka", "Papakha", "Fez", "Turban", "Dastar", "Keffiyeh", "Taqiyah", "Kippah", "Hijab", "Conical hat", "Kasa", "Chullo", "Toque", "Pillbox hat", "Fascinator", "Bonnet", "Capotain", "Bicorne", "Tricorne", "Shako", "Busby", "Pith helmet", "Hard hat", "Boonie hat", "Visor", "Bandana", "Kufi", "Akol", "Songkok", "Peci", "Gho", "Zucchetto", "Mitre", "Akubra", "Wide-brimmed hat", "Bowler"],
        "max_items": 110,
        "decoys": ["Pork pie hat", "Ushanka", "Deerstalker"],
    },

    # --- Pack: Asia Spotlight (expansions) ---
    {
        "id": "p-indian-sweets",
        "packId": "pack-asia",
        "slug": "south-asian-sweets",
        "promptText": "Name a South Asian sweet or dessert",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Traditional mithai, puddings, and sweets from India, Pakistan, Bangladesh, Nepal & Sri Lanka",
            "granularity": "Sweet name",
            "scope": "South Asia",
            "exclusions": "No savory snacks",
            "examples": ["Gulab jamun", "Mysore pak", "Mishti doi"],
        },
        "categories": ["Indian sweets and desserts"],
        "titles": ["Gulab jamun", "Jalebi", "Rasgulla", "Rasmalai", "Kaju katli", "Barfi", "Laddu", "Besan laddu", "Motichoor laddu", "Kheer", "Payasam", "Halwa", "Gajar ka halwa", "Soan papdi", "Mysore pak", "Sandesh", "Mishti doi", "Cham cham", "Peda", "Kalakand", "Malpua", "Imarti", "Ghevar", "Balushahi", "Puran poli", "Modak", "Shrikhand", "Basundi", "Rabri", "Phirni", "Falooda", "Kulfi", "Petha", "Chikki", "Patisa", "Kaja", "Khaja", "Ada pradhaman", "Unniyappam", "Pootharekulu", "Ariselu", "Bobbatlu", "Bebinca", "Sohan halwa", "Shahi tukda", "Double ka meetha", "Khubani ka meetha", "Watalappan", "Kavum", "Sel roti"],
        "max_items": 100,
        "decoys": ["Mysore pak", "Mishti doi", "Bebinca"],
    },
    {
        "id": "p-east-asian-dishes",
        "packId": "pack-asia",
        "slug": "east-asian-dishes",
        "promptText": "Name an East Asian dish",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Traditional dishes from China, Japan, Korea, Taiwan & Mongolia",
            "granularity": "Dish name",
            "scope": "East Asia",
            "exclusions": "No Western fast food unless locally adapted dish",
            "examples": ["Sushi", "Mapo tofu", "Okonomiyaki"],
        },
        "categories": ["Japanese cuisine", "Korean cuisine", "Chinese cuisine"],
        "titles": ["Sushi", "Sashimi", "Ramen", "Udon", "Soba", "Tempura", "Tonkatsu", "Okonomiyaki", "Takoyaki", "Yakitori", "Onigiri", "Gyoza", "Miso soup", "Sukiyaki", "Shabu-shabu", "Katsudon", "Oyakodon", "Gyudon", "Unadon", "Chawanmushi", "Tamagoyaki", "Karaage", "Oden", "Natō", "Kimchi", "Bibimbap", "Bulgogi", "Galbi", "Samgyeopsal", "Tteokbokki", "Japchae", "Kimbap", "Pajeon", "Naengmyeon", "Jjajangmyeon", "Sundubu-jjigae", "Samgyetang", "Bossam", "Jokbal", "Bingsu", "Peking duck", "Dim sum", "Xiaolongbao", "Char siu", "Mapo tofu", "Kung Pao chicken", "Hot pot", "Dan dan noodles", "Chow mein", "Fried rice", "Congee", "Baozi", "Jiaozi", "Wonton", "Zongzi", "Scallion pancake", "Sweet and sour pork", "Beef noodle soup", "Lu rou fan", "Stinky tofu", "Oyster omelette", "Buuz", "Khuushuur", "Tsuivan"],
        "max_items": 130,
        "decoys": ["Okonomiyaki", "Chawanmushi", "Buuz"],
    },
    {
        "id": "p-asian-rivers",
        "packId": "pack-asia",
        "slug": "asian-dishes-se",
        "promptText": "Name a Southeast Asian dish",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Dishes from Thailand, Vietnam, Indonesia, Malaysia, Philippines, Singapore, Myanmar, Laos & Cambodia",
            "granularity": "Dish name",
            "scope": "Southeast Asia",
            "exclusions": "No European dishes",
            "examples": ["Pad Thai", "Rendang", "Mohinga"],
        },
        "categories": ["Thai cuisine", "Vietnamese cuisine", "Indonesian cuisine", "Filipino cuisine"],
        "titles": ["Pad Thai", "Tom yum", "Green curry", "Massaman curry", "Panang curry", "Som tam", "Khao soi", "Pad see ew", "Pad kra pao", "Larb", "Pho", "Bánh mì", "Bún chả", "Cao lầu", "Gỏi cuốn", "Bánh xèo", "Phở", "Cơm tấm", "Nasi goreng", "Rendang", "Satay", "Gado-gado", "Soto", "Nasi padang", "Bakso", "Tempeh", "Rawon", "Gudeg", "Nasi lemak", "Char kway teow", "Laksa", "Roti canai", "Hainanese chicken rice", "Chilli crab", "Kaya toast", "Adobo", "Sinigang", "Lechon", "Sisig", "Kare-kare", "Pancit", "Lumpia", "Arroz caldo", "Mohinga", "Shan noodles", "Amok", "Num banh chok", "Khao poon", "Or lam", "Ambuyat"],
        "max_items": 110,
        "decoys": ["Khao soi", "Rendang", "Mohinga"],
    },

    # --- Pack: Europe Deep Dive (regional EU) ---
    {
        "id": "p-eu-languages",
        "packId": "pack-europe",
        "slug": "european-languages",
        "promptText": "Name a language spoken natively in Europe",
        "categoryDomain": "Language",
        "categoryType": "language",
        "contract": {
            "accepts": "National, regional, minority, or historic European languages",
            "granularity": "Language name",
            "scope": "Europe",
            "exclusions": "No programming languages",
            "examples": ["French", "Basque", "Sardinian"],
        },
        "categories": ["Languages of Europe"],
        "titles": ["English", "French", "German", "Spanish", "Italian", "Portuguese", "Dutch", "Polish", "Ukrainian", "Russian", "Romanian", "Czech", "Slovak", "Hungarian", "Greek", "Bulgarian", "Croatian", "Serbian", "Slovenian", "Bosnian", "Montenegrin", "Albanian", "Macedonian", "Swedish", "Norwegian", "Danish", "Finnish", "Icelandic", "Faroese", "Estonian", "Latvian", "Lithuanian", "Belarusian", "Irish", "Scottish Gaelic", "Welsh", "Breton", "Cornish", "Manx", "Basque", "Catalan", "Galician", "Asturian", "Occitan", "Corsican", "Sardinian", "Sicilian", "Neapolitan", "Venetian", "Friulian", "Ladin", "Romansh", "Luxembourgish", "Frisian", "Low German", "Scots", "Sami", "Maltese", "Yiddish", "Romani", "Georgian", "Armenian", "Turkish", "Azerbaijani", "Latin", "Ancient Greek", "Old Norse"],
        "max_items": 110,
        "decoys": ["Basque", "Romansh", "Maltese"],
    },
    {
        "id": "p-eu-dishes",
        "packId": "pack-europe",
        "slug": "european-dishes",
        "promptText": "Name a traditional European dish",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Classic savory dishes from European regional cuisines",
            "granularity": "Dish name",
            "scope": "Europe",
            "exclusions": "No raw plain vegetables",
            "examples": ["Paella", "Pierogi", "Cepelinai"],
        },
        "categories": ["Italian cuisine", "French cuisine", "German cuisine", "Spanish cuisine"],
        "titles": ["Pizza", "Risotto", "Lasagna", "Ossobuco", "Arancini", "Bruschetta", "Carpaccio", "Paella", "Gazpacho", "Tortilla española", "Fabada", "Jamón ibérico", "Coq au vin", "Ratatouille", "Cassoulet", "Bouillabaisse", "Quiche", "Escargot", "Beef bourguignon", "Tartiflette", "Steak tartare", "Crêpe", "Galette", "Schnitzel", "Bratwurst", "Currywurst", "Sauerbraten", "Spätzle", "Maultaschen", "Pretzel", "Pierogi", "Bigos", "Żurek", "Gołąbki", "Goulash", "Lángos", "Svíčková", "Borscht", "Varenyky", "Pelmeni", "Stroganoff", "Moussaka", "Spanakopita", "Souvlaki", "Gyro", "Dolma", "Sarma", "Ćevapi", "Burek", "Shopska salad", "Haggis", "Fish and chips", "Shepherd's pie", "Bangers and mash", "Yorkshire pudding", "Irish stew", "Colcannon", "Boxty", "Smørrebrød", "Köttbullar", "Gravlax", "Surströmming", "Karjalanpiirakka", "Rakfisk", "Fondue", "Raclette", "Rösti", "Moules-frites", "Stoofvlees", "Stamppot", "Bitterballen", "Bacalhau", "Francesinha", "Caldo verde", "Cepelinai", "Khachapuri", "Khinkali", "Palt"],
        "max_items": 150,
        "decoys": ["Pierogi", "Khachapuri", "Cepelinai"],
    },
    {
        "id": "p-eu-castles",
        "packId": "pack-europe",
        "slug": "european-castles",
        "promptText": "Name a European castle or palace",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Real historic castles, fortresses, or royal palaces in Europe",
            "granularity": "Castle/palace name",
            "scope": "Europe",
            "exclusions": "No theme-park replicas",
            "examples": ["Neuschwanstein Castle", "Bran Castle", "Malbork Castle"],
        },
        "categories": ["Castles in Germany", "Castles in Scotland", "Castles in France", "Castles in England"],
        "titles": ["Neuschwanstein Castle", "Hohenzollern Castle", "Heidelberg Castle", "Eltz Castle", "Wartburg", "Edinburgh Castle", "Stirling Castle", "Eilean Donan", "Balmoral Castle", "Windsor Castle", "Warwick Castle", "Alnwick Castle", "Tower of London", "Buckingham Palace", "Hampton Court Palace", "Palace of Versailles", "Château de Chambord", "Château de Chenonceau", "Château de Fontainebleau", "Mont-Saint-Michel", "Carcassonne", "Alhambra", "Alcázar of Segovia", "Royal Palace of Madrid", "Pena Palace", "Belém Tower", "Castel Sant'Angelo", "Doge's Palace", "Prague Castle", "Karlštejn Castle", "Český Krumlov Castle", "Bran Castle", "Peleș Castle", "Corvin Castle", "Buda Castle", "Schönbrunn Palace", "Hohensalzburg Fortress", "Malbork Castle", "Wawel Castle", "Kronborg", "Frederiksborg Castle", "Drottningholm Palace", "Akershus Fortress", "Winter Palace", "Peterhof Palace", "Predjama Castle", "Bled Castle", "Chillon Castle", "Trakai Island Castle", "Spiš Castle"],
        "max_items": 140,
        "decoys": ["Eltz Castle", "Malbork Castle", "Predjama Castle"],
    },

    # --- Pack: Americas & Caribbean (regional AM) ---
    {
        "id": "p-us-states",
        "packId": "pack-americas",
        "slug": "us-states-territories",
        "promptText": "Name a US state or territory",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "All 50 US states plus inhabited US territories & DC",
            "granularity": "State or territory name",
            "scope": "United States",
            "exclusions": "No cities like Miami or Dallas",
            "examples": ["California", "Wyoming", "American Samoa"],
        },
        "categories": [],
        "titles": ["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming", "Puerto Rico", "Guam", "American Samoa", "United States Virgin Islands", "Northern Mariana Islands", "Washington, D.C."],
        "max_items": 60,
        "decoys": ["Wyoming", "Delaware", "Vermont"],
    },
    {
        "id": "p-latam-dishes",
        "packId": "pack-americas",
        "slug": "latin-american-dishes",
        "promptText": "Name a Latin American or Caribbean dish",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Traditional dishes from Mexico, Central America, South America & Caribbean",
            "granularity": "Dish name",
            "scope": "Americas & Caribbean",
            "exclusions": "No European or Asian dishes",
            "examples": ["Tacos", "Ceviche", "Pupusa"],
        },
        "categories": ["Mexican cuisine", "Peruvian cuisine", "Brazilian cuisine", "Caribbean cuisine"],
        "titles": ["Taco", "Burrito", "Enchilada", "Quesadilla", "Tamale", "Pozole", "Mole", "Guacamole", "Elote", "Chilaquiles", "Torta", "Cochinita pibil", "Birria", "Al pastor", "Carnitas", "Ceviche", "Lomo saltado", "Ají de gallina", "Anticucho", "Causa limeña", "Rocoto relleno", "Papa a la huancaína", "Feijoada", "Moqueca", "Pão de queijo", "Coxinha", "Acarajé", "Churrasco", "Brigadeiro", "Arepa", "Bandeja paisa", "Ajiaco", "Empanada", "Asado", "Choripán", "Milanesa", "Chimichurri", "Locro", "Pastel de choclo", "Curanto", "Pabellón criollo", "Hallaca", "Cachapa", "Tequeño", "Pupusa", "Gallo pinto", "Casado", "Ropa vieja", "Tostones", "Mofongo", "Jerk chicken", "Ackee and saltfish", "Patties", "Callaloo", "Roti", "Doubles", "Griot", "Soup joumou", "Salteña", "Sopa paraguaya", "Chipa", "Sancocho", "Baleada"],
        "max_items": 130,
        "decoys": ["Pupusa", "Mofongo", "Causa limeña"],
    },
    {
        "id": "p-americas-parks",
        "packId": "pack-americas",
        "slug": "americas-national-parks",
        "promptText": "Name a national park in North or South America",
        "categoryDomain": "Geography",
        "categoryType": "place",
        "contract": {
            "accepts": "Official national parks in Canada, US, Mexico, Central & South America",
            "granularity": "Park name",
            "scope": "Americas",
            "exclusions": "No amusement parks",
            "examples": ["Yosemite", "Banff", "Tayrona"],
        },
        "categories": ["National parks of the United States", "National parks of Canada", "National parks of Chile", "National parks of Brazil"],
        "titles": ["Yellowstone National Park", "Yosemite National Park", "Grand Canyon National Park", "Zion National Park", "Arches National Park", "Bryce Canyon National Park", "Joshua Tree National Park", "Death Valley National Park", "Sequoia National Park", "Redwood National and State Parks", "Olympic National Park", "Mount Rainier National Park", "Crater Lake National Park", "Everglades National Park", "Great Smoky Mountains National Park", "Shenandoah National Park", "Acadia National Park", "Badlands National Park", "Grand Teton National Park", "Rocky Mountain National Park", "Big Bend National Park", "Denali National Park", "Banff National Park", "Jasper National Park", "Yoho National Park", "Pacific Rim National Park Reserve", "Gros Morne National Park", "Torres del Paine National Park", "Los Glaciares National Park", "Iguazu National Park", "Tayrona National Natural Park", "Manuel Antonio National Park", "Tortuguero National Park", "Corcovado National Park", "Lençóis Maranhenses National Park", "Chapada Diamantina National Park", "Manú National Park", "Huascarán National Park", "Tikal National Park", "Copper Canyon"],
        "max_items": 130,
        "decoys": ["Banff National Park", "Tayrona National Natural Park"],
    },

    # --- Pack: Africa, MENA & Oceania (regional AF) ---
    {
        "id": "p-africa-mena-dishes",
        "packId": "pack-africa-oceania",
        "slug": "africa-mena-dishes",
        "promptText": "Name an African or Middle Eastern dish",
        "categoryDomain": "Food",
        "categoryType": "dish",
        "contract": {
            "accepts": "Traditional savory or sweet dishes from Africa & the Middle East",
            "granularity": "Dish name",
            "scope": "Africa & MENA",
            "exclusions": "No European pastas",
            "examples": ["Falafel", "Jollof rice", "Injera"],
        },
        "categories": ["African cuisine", "Middle Eastern cuisine", "Moroccan cuisine", "Ethiopian cuisine"],
        "titles": ["Falafel", "Hummus", "Shawarma", "Kebab", "Shakshuka", "Baba ghanoush", "Tabbouleh", "Fattoush", "Kibbeh", "Dolma", "Mansaf", "Kabsa", "Mandi", "Maqluba", "Mujadara", "Ful medames", "Koshari", "Molokhia", "Knafeh", "Baklava", "Couscous", "Tagine", "Harira", "Pastilla", "Msemen", "Jollof rice", "Egusi soup", "Fufu", "Pounded yam", "Suya", "Moi moi", "Akara", "Waakye", "Banku", "Red-red", "Thieboudienne", "Yassa", "Mafé", "Attiéké", "Ndole", "Injera", "Doro wat", "Shiro", "Kitfo", "Tibs", "Ugali", "Nyama choma", "Sukuma wiki", "Pilau", "Biryani", "Sadza", "Bobotie", "Biltong", "Bunny chow", "Boerewors", "Chakalaka", "Potjiekos", "Gatsby", "Romazava", "Kachumbari", "Mandazi", "Chapati", "Samosa", "Pide", "Lahmacun", "Menemen", "İskender kebap", "Ghormeh sabzi", "Fesenjan", "Tahdig", "Chelo kebab"],
        "max_items": 130,
        "decoys": ["Jollof rice", "Thieboudienne", "Bobotie"],
    },
    {
        "id": "p-australian-wildlife",
        "packId": "pack-africa-oceania",
        "slug": "oceania-wildlife",
        "promptText": "Name a native animal of Australia or New Zealand",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Animals endemic or native to Australia, Tasmania, or New Zealand",
            "granularity": "Common species name",
            "scope": "Australia & New Zealand",
            "exclusions": "No introduced species like rabbits or cane toads",
            "examples": ["Kangaroo", "Quokka", "Kakapo"],
        },
        "categories": ["Marsupials of Australia", "Endemic birds of New Zealand"],
        "titles": ["Kangaroo", "Red kangaroo", "Koala", "Wombat", "Platypus", "Echidna", "Tasmanian devil", "Quokka", "Wallaby", "Quoll", "Bilby", "Numbat", "Sugar glider", "Possum", "Brushtail possum", "Ringtail possum", "Tree-kangaroo", "Bettong", "Potoroo", "Bandicoot", "Dingo", "Emu", "Cassowary", "Kookaburra", "Lyrebird", "Budgerigar", "Cockatiel", "Galah", "Sulphur-crested cockatoo", "Rainbow lorikeet", "Black swan", "Kiwi (bird)", "Kakapo", "Kea", "Tui", "Weka", "Takahē", "Pūkeko", "Morepork", "Fantail", "Tuatara", "Saltwater crocodile", "Thorny devil", "Frill-necked lizard", "Blue-tongued skink", "Taipan", "Redback spider", "Funnel-web spider", "Box jellyfish", "Blue-ringed octopus", "Dugong", "Fairy penguin", "Leafy seadragon"],
        "max_items": 120,
        "decoys": ["Quokka", "Numbat", "Kakapo"],
    },
    {
        "id": "p-african-wildlife",
        "packId": "pack-africa-oceania",
        "slug": "african-wildlife",
        "promptText": "Name a wild animal native to Africa",
        "categoryDomain": "Nature",
        "categoryType": "organism",
        "contract": {
            "accepts": "Wild mammals, birds, and reptiles native to Africa",
            "granularity": "Common species name",
            "scope": "Africa",
            "exclusions": "No penguins from Antarctica or tigers from Asia",
            "examples": ["African elephant", "Okapi", "Shoebill"],
        },
        "categories": ["Mammals of Africa", "Birds of Africa"],
        "titles": ["Lion", "African bush elephant", "African forest elephant", "Cheetah", "Leopard", "Giraffe", "Hippopotamus", "Pygmy hippopotamus", "White rhinoceros", "Black rhinoceros", "African buffalo", "Zebra", "Wildebeest", "Okapi", "Warthog", "Red river hog", "Spotted hyena", "Striped hyena", "Aardwolf", "African wild dog", "Black-backed jackal", "Fennec fox", "Bat-eared fox", "Meerkat", "Mongoose", "Serval", "Caracal", "Aardvark", "Pangolin", "Springbok", "Impala", "Kudu", "Eland", "Oryx", "Gerenuk", "Dik-dik", "Hartebeest", "Sable antelope", "Bongo", "Klipspringer", "Baboon", "Mandrill", "Gorilla", "Chimpanzee", "Bonobo", "Ring-tailed lemur", "Ostrich", "Secretarybird", "Shoebill", "Marabou stork", "African fish eagle", "Lilac-breasted roller", "Hoopoe", "African grey parrot", "Nile crocodile", "Black mamba", "Puff adder", "African penguin", "Rock hyrax", "Honey badger", "Genet", "Civet"],
        "max_items": 130,
        "decoys": ["Okapi", "Shoebill", "Gerenuk"],
    },
]

# Category enrichments appended directly onto EXISTING 45 prompts (additive only!)
EXISTING_ENRICHMENTS: dict[str, list[str]] = {
    "p-world-capitals": [],
    "p-major-rivers": ["Rivers of Europe", "Rivers of Asia", "Rivers of Africa"],
    "p-world-deserts": ["Deserts of Asia", "Deserts of Africa", "Deserts of Australia"],
    "p-world-islands": ["Islands of the Mediterranean", "Islands of Japan", "Islands of Indonesia"],
    "p-mountain-peaks": ["Eight-thousanders", "Ultra-prominent peaks"],
    "p-wild-mammals": ["Carnivora", "Ungulates", "Rodents"],
    "p-birds": ["Birds of prey", "Owls", "Parrots", "Penguins"],
    "p-fish": ["Freshwater fish", "Coral reef fish"],
    "p-reptiles": ["Snakes", "Turtles", "Lizards"],
    "p-trees": ["Trees", "Conifers", "Palms"],
    "p-dinosaurs": ["Theropods", "Sauropods", "Ceratopsians"],
    "p-fruits": ["Tropical fruit", "Citrus", "Berries"],
    "p-cheeses": ["French cheeses", "Italian cheeses", "British cheeses"],
    "p-breads": ["Flatbreads", "European breads"],
    "p-pasta": ["Pasta"],
    "p-world-dishes": ["National dishes"],
    "p-instruments": ["String instruments", "Percussion instruments", "Woodwind instruments", "Brass instruments"],
    "p-music-genres": ["Electronic music genres", "Rock music genres", "Jazz genres"],
    "p-board-games": ["Board games", "Abstract strategy games"],
    "p-martial-arts": ["Martial arts"],
    "p-olympic-sports": ["Summer Olympic sports"],
    "p-programming-languages": ["Object-oriented programming languages", "Functional programming languages", "Scripting languages"],
}


def http_get_json(url: str, timeout: int = 20) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_category_members(category: str, limit: int = 55) -> list[str]:
    params = {
        "action": "query",
        "format": "json",
        "list": "categorymembers",
        "cmtitle": f"Category:{category}",
        "cmnamespace": "0",
        "cmtype": "page",
        "cmlimit": str(min(120, limit)),
    }
    url = f"{WIKI_API}?{urllib.parse.urlencode(params)}"
    try:
        data = http_get_json(url, timeout=18)
    except Exception as exc:
        print(f"  [warn] category '{category}' failed: {exc}", file=sys.stderr)
        return []
    out: list[str] = []
    for m in data.get("query", {}).get("categorymembers", []):
        t = (m.get("title") or "").strip()
        if not t or len(t) > 54 or BAD_TITLE_RE.search(t):
            continue
        if "(" in t and "disambiguation" in t.lower():
            continue
        out.append(t)
    return out


def fetch_wiki_batch(titles: list[str]) -> dict[str, dict[str, Any]]:
    params = {
        "action": "query",
        "format": "json",
        "redirects": "1",
        "prop": "pageprops|pageviews|description",
        "ppprop": "wikibase_item",
        "pvipdays": "60",
        "titles": "|".join(titles),
    }
    url = f"{WIKI_API}?{urllib.parse.urlencode(params)}"
    try:
        data = http_get_json(url, timeout=22)
    except Exception as exc:
        print(f"  [warn] wiki batch failed: {exc}", file=sys.stderr)
        return {}

    query = data.get("query", {})
    norm = {x["from"]: x["to"] for x in query.get("normalized", [])}
    redir = {x["from"]: x["to"] for x in query.get("redirects", [])}
    pages = query.get("pages", {})
    by_title: dict[str, dict[str, Any]] = {}
    for pg in pages.values():
        if "missing" in pg:
            continue
        t = pg.get("title", "")
        qid = (pg.get("pageprops") or {}).get("wikibase_item")
        pv_vals = [v for v in (pg.get("pageviews") or {}).values() if isinstance(v, (int, float))]
        pv_annual = int(sum(pv_vals) * (365 / max(1, len(pv_vals)))) if pv_vals else 0
        by_title[t] = {
            "title": t,
            "qid": qid,
            "pageviews": pv_annual,
            "description": pg.get("description") or "",
        }

    out: dict[str, dict[str, Any]] = {}
    for orig in titles:
        cur = redir.get(norm.get(orig, orig), norm.get(orig, orig))
        if cur in by_title:
            out[orig] = by_title[cur]
    return out


def fetch_wikidata_batch(qids: list[str]) -> dict[str, dict[str, Any]]:
    params = {
        "action": "wbgetentities",
        "format": "json",
        "ids": "|".join(qids),
        "props": "labels|descriptions|aliases|sitelinks",
        "languages": "en",
    }
    url = f"{WIKIDATA_API}?{urllib.parse.urlencode(params)}"
    try:
        data = http_get_json(url, timeout=22)
    except Exception as exc:
        print(f"  [warn] wikidata batch failed: {exc}", file=sys.stderr)
        return {}
    out: dict[str, dict[str, Any]] = {}
    for qid, ent in (data.get("entities") or {}).items():
        if "missing" in ent:
            continue
        label = (ent.get("labels", {}).get("en") or {}).get("value")
        desc = (ent.get("descriptions", {}).get("en") or {}).get("value", "")
        aliases = [a.get("value", "") for a in ent.get("aliases", {}).get("en", []) if a.get("value")][:10]
        sitelinks = len(ent.get("sitelinks") or {})
        out[qid] = {
            "qid": qid,
            "label": label,
            "description": desc,
            "aliases": aliases,
            "sitelinks": sitelinks,
        }
    return out


def chunks(seq: list[str], size: int) -> list[list[str]]:
    return [seq[i : i + size] for i in range(0, len(seq), size)]


def clean_canonical(title: str) -> str:
    return title.split(" (")[0].strip()


def is_clean_answer(canonical: str, desc: str, sitelinks: int, is_curated: bool) -> bool:
    if not canonical or len(canonical) < 2 or len(canonical) > 56:
        return False
    if BAD_TITLE_RE.search(canonical):
        return False
    if desc and BAD_DESC_RE.search(desc):
        return False
    if not is_curated:
        # Strict filter for category-scraped entries to keep Atlas crisp!
        if not desc or sitelinks < 2:
            return False
    return True


def main() -> None:
    seed = json.load(open(SEED_FILE, "r", encoding="utf-8"))
    existing_pack_ids = {p["id"] for p in seed["packs"]}
    for pk in NEW_PACKS:
        if pk["id"] not in existing_pack_ids:
            seed["packs"].append(pk)
            existing_pack_ids.add(pk["id"])

    existing_prompt_map = {p["id"]: p for p in seed["prompts"]}

    # 1. Gather all unique categories to scrape in parallel
    all_cats = sorted(
        {c for p in NEW_PROMPTS for c in p.get("categories", [])}
        | {c for cats in EXISTING_ENRICHMENTS.values() for c in cats}
    )
    print(f"Scraping {len(all_cats)} Wikipedia categories for long-tail answers...")
    cat_results: dict[str, list[str]] = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = {pool.submit(fetch_category_members, cat, 60): cat for cat in all_cats}
        for i, fut in enumerate(as_completed(futs), 1):
            cat_results[futs[fut]] = fut.result()
            if i % 20 == 0 or i == len(futs):
                print(f"  Categories: {i}/{len(futs)}")

    # 2. Collect candidate titles per prompt (curated first, then scraped up to cap)
    prompt_candidates: dict[str, tuple[list[str], set[str]]] = {}
    for p in NEW_PROMPTS:
        if p["id"] in existing_prompt_map:
            continue
        curated = list(dict.fromkeys(p["titles"]))
        curated_set = set(curated)
        combined = list(curated)
        seen = set(curated)
        max_items = p.get("max_items", 130)
        for cat in p.get("categories", []):
            for t in cat_results.get(cat, []):
                if len(combined) >= max_items:
                    break
                if t not in seen:
                    seen.add(t)
                    combined.append(t)
        prompt_candidates[p["id"]] = (combined, curated_set)

    # Also enrich existing prompts (additive only!)
    enrich_candidates: dict[str, list[str]] = {}
    for pid, cats in EXISTING_ENRICHMENTS.items():
        if pid not in existing_prompt_map or not cats:
            continue
        existing_labels = {a["canonicalLabel"].lower() for a in existing_prompt_map[pid]["answers"]}
        added: list[str] = []
        seen = set()
        for cat in cats:
            for t in cat_results.get(cat, []):
                if len(added) >= 75:
                    break
                c = clean_canonical(t).lower()
                if c not in existing_labels and t not in seen:
                    seen.add(t)
                    added.append(t)
        if added:
            enrich_candidates[pid] = added

    all_titles = sorted(
        {t for pair in prompt_candidates.values() for t in pair[0]}
        | {t for lst in enrich_candidates.values() for t in lst}
    )
    print(f"Fetching Wikipedia metadata for {len(all_titles)} unique titles...")
    wiki_lookup: dict[str, dict[str, Any]] = {}
    w_batches = chunks(all_titles, 45)
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(fetch_wiki_batch, b) for b in w_batches]
        for i, fut in enumerate(as_completed(futs), 1):
            wiki_lookup.update(fut.result())
            if i % 20 == 0 or i == len(futs):
                print(f"  Wiki batches: {i}/{len(futs)}")

    all_qids = sorted({v["qid"] for v in wiki_lookup.values() if v.get("qid")})
    print(f"Fetching Wikidata entities (sitelinks & aliases) for {len(all_qids)} QIDs...")
    wd_lookup: dict[str, dict[str, Any]] = {}
    q_batches = chunks(all_qids, 45)
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(fetch_wikidata_batch, b) for b in q_batches]
        for i, fut in enumerate(as_completed(futs), 1):
            wd_lookup.update(fut.result())
            if i % 20 == 0 or i == len(futs):
                print(f"  Wikidata batches: {i}/{len(futs)}")

    def build_answer(title: str, is_curated: bool, decoys: set[str]) -> dict[str, Any] | None:
        wiki = wiki_lookup.get(title)
        if not is_curated and not wiki:
            return None
        qid = wiki.get("qid") if wiki else None
        if not is_curated and not qid:
            return None
        wd = wd_lookup.get(qid) if qid else None
        canonical = clean_canonical(title)
        desc = ((wd.get("description") if wd else "") or (wiki.get("description") if wiki else "") or "").strip()
        sl = wd["sitelinks"] if wd else (15 if is_curated else 0)
        pv = wiki["pageviews"] if wiki else 12000
        if not is_clean_answer(canonical, desc, sl, is_curated):
            return None

        raw_aliases: list[str] = []
        if title != canonical:
            raw_aliases.append(title)
        if wd and wd.get("label") and wd["label"].lower() != canonical.lower():
            raw_aliases.append(wd["label"])
        if wd:
            raw_aliases.extend(wd.get("aliases", []))

        dedup_aliases: list[str] = []
        seen_al = {canonical.lower()}
        for a in raw_aliases:
            ac = a.strip()
            if ac and ac.lower() not in seen_al and len(ac) <= 60:
                dedup_aliases.append(ac)
                seen_al.add(ac.lower())

        return {
            "wikidataId": qid,
            "canonicalLabel": canonical,
            "aliases": dedup_aliases[:12],
            "baselinePageviews": pv,
            "baselineSitelinks": sl,
            "explanation": desc,
            "isDecoyOverride": (canonical.lower() in decoys or title.lower() in decoys),
        }

    # 3. Append enrichments to existing prompts
    enriched_added = 0
    for pid, titles in enrich_candidates.items():
        pr = existing_prompt_map[pid]
        seen_labels = {a["canonicalLabel"].lower() for a in pr["answers"]}
        seen_qids = {a["wikidataId"] for a in pr["answers"] if a.get("wikidataId")}
        for t in titles:
            ans = build_answer(t, is_curated=False, decoys=set())
            if not ans:
                continue
            if ans["canonicalLabel"].lower() in seen_labels:
                continue
            if ans["wikidataId"] and ans["wikidataId"] in seen_qids:
                continue
            seen_labels.add(ans["canonicalLabel"].lower())
            if ans["wikidataId"]:
                seen_qids.add(ans["wikidataId"])
            pr["answers"].append(ans)
            enriched_added += 1

    # 4. Append new prompts
    new_prompt_count = 0
    new_answer_count = 0
    regional_packs = {"pack-asia", "pack-europe", "pack-americas", "pack-africa-oceania"}
    for p in NEW_PROMPTS:
        if p["id"] in existing_prompt_map:
            continue
        titles, curated_set = prompt_candidates[p["id"]]
        decoys = {d.lower() for d in p.get("decoys", [])}
        seen_labels: set[str] = set()
        seen_qids: set[str] = set()
        ans_list: list[dict[str, Any]] = []
        for t in titles:
            ans = build_answer(t, is_curated=(t in curated_set), decoys=decoys)
            if not ans:
                continue
            if ans["canonicalLabel"].lower() in seen_labels:
                continue
            if ans["wikidataId"] and ans["wikidataId"] in seen_qids:
                continue
            seen_labels.add(ans["canonicalLabel"].lower())
            if ans["wikidataId"]:
                seen_qids.add(ans["wikidataId"])
            ans_list.append(ans)

        if len(ans_list) < 20:
            print(f"  [skip] {p['id']} only got {len(ans_list)} answers", file=sys.stderr)
            continue

        new_prompt_count += 1
        new_answer_count += len(ans_list)
        seed["prompts"].append({
            "id": p["id"],
            "packId": p["packId"],
            "slug": p["slug"],
            "promptText": p["promptText"],
            "categoryDomain": p["categoryDomain"],
            "categoryType": p["categoryType"],
            "contract": p["contract"],
            "wikidataConfig": {
                "allowedClasses": [],
                "constraintHint": p["contract"]["accepts"],
                "descriptionMustMatchAny": [],
            },
            "isDailyEligible": p["packId"] not in regional_packs,
            "answers": ans_list,
        })

    # Recompute stats & write
    total_answers = sum(len(pr["answers"]) for pr in seed["prompts"])
    verified_qids = sum(1 for pr in seed["prompts"] for a in pr["answers"] if a.get("wikidataId"))
    seed["generatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    seed["stats"] = {
        "packCount": len(seed["packs"]),
        "promptCount": len(seed["prompts"]),
        "answerCount": total_answers,
        "verifiedQidCount": verified_qids,
    }

    with open(SEED_FILE, "w", encoding="utf-8") as f:
        json.dump(seed, f, ensure_ascii=False, indent=2)

    print(
        f"DONE! Added {new_prompt_count} prompts, {new_answer_count} new answers, "
        f"+{enriched_added} enriched onto existing prompts.\n"
        f"TOTALS: {seed['stats']['packCount']} packs, {seed['stats']['promptCount']} prompts, "
        f"{total_answers} answers ({verified_qids} verified Wikidata QIDs)."
    )


if __name__ == "__main__":
    main()
