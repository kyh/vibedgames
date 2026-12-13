/** Cars on the board: humans first, bots fill the rest. */
export const GRID_SIZE = 8;

/** Humans one room holds; the SDK overflows the rest into a sibling room. */
export const MAX_PLAYERS = 8;
export const ROOM_ID = "bonk-derby-v3";

export const ROUND_MS = 120_000;
export const COUNTDOWN_MS = 4000;
export const RESULTS_MS = 9000;

/** The rim of the board starts blinking this long before the round ends, then drops. */
export const SHRINK_MS = 35_000;
export const SHRINK_WARN_MS = 3000;

/** The sim's fixed step, and the most steps one frame may run. */
export const STEP = 1 / 60;
export const MAX_STEPS = 4;

/**
 * What an even car does on its wheels: top speed on the pedal and with the
 * boost held, the force at its driven wheels and the mass that force moves.
 * Each kind scales these.
 */
export const MAX_SPEED = 20;
export const BOOST_SPEED = 30;
export const ENGINE = 2600;
export const BASE_MASS = 250;

/** Seconds a full meter lasts, seconds to refill it, and the wait before it starts refilling. */
export const BOOST_SECONDS = 1;
export const BOOST_REFILL = 5;
export const BOOST_REST = 0.5;

/** The meter has to be this full to start a boost, and a knock-off gives this much back. */
export const BOOST_MIN = 0.2;
export const BOOST_REWARD = 0.5;

/** Collision radius of a car, and its nose from its centre. */
export const CAR_RADIUS = 1.2;
export const CAR_NOSE = 1.3;

/** Seconds a car falls before it is out. */
export const FALL_SECONDS = 0.7;

/** A press of the attack button, and of the special's, is remembered this long. */
export const ATTACK_BUFFER = 0.15;
export const SPECIAL_BUFFER = 0.3;

/** Extra throw per unit of the attacker's speed along the blow. */
export const SPEED_THROW = 0.1;

/**
 * Damage: every blow adds to it, and a car flies this much further per point.
 * A fresh car is shoved; at 100 the same blow throws it over two and a half
 * times as far.
 */
export const DAMAGE_GAIN = 0.016;
export const DAMAGE_MAX = 300;

/**
 * A blow's reach is how far, in world units, it throws a fresh car of even
 * weight across open floor. It hops `HOP` high for a reach of five.
 */
export const THROW_SCALE = 1;

/** A thrown car lands and scrubs: it covers about this share of what a clean slide would. */
export const LANDING_KEEPS = 0.66;

/**
 * A blow with this much lift is a lob, thrown this many times steeper than it
 * is long, and flatter once it would be in the air longer than the last number
 * of seconds: that is shorter than the reload of the car that lobs.
 */
export const LOB_LIFT = 1.5;
export const LOB_STEEP = 2.2;
export const LOB_AIR_MOST = 1;

/** A lob comes down rolling: it is thrown this share of its reach and rolls out the rest. */
export const LOB_KEEPS = 0.95;
export const HOP = 0.9;

/**
 * The longest a thrown car goes without its wheel, then seconds for it to come
 * back. Together they are shorter than the quickest attack's reload, so no car
 * is hit again by the car that threw it before it has had its wheel back.
 */
export const STAGGER_MOST = 0.5;
export const STAGGER_EASE = 0.2;

/** Speed the attacker is pushed back with as a punch lands, and lunges with on a boosted one. */
export const PUNCH_RECOIL = 4;
export const PUNCH_LUNGE = 5;

/** Speed a dash adds along the nose. */
export const DASH_SPEED = 12;

/** Two bumpers meeting send both cars back at this speed. */
export const CLASH_SPEED = 9;

/** A ram needs this closing speed, which only a boost reaches. */
export const RAM_MIN = 24;
export const RAM_THROW = 2.8;
export const RAM_DAMAGE = 5;

/** What the board's own toys throw a fresh car, and the damage they do. */
export const BUMPER_THROW = 2.6;
export const SWEEPER_THROW = 4.4;
export const PISTON_THROW = 5.6;
export const BUMPER_DAMAGE = 5;
export const SWEEPER_DAMAGE = 10;
export const PISTON_DAMAGE = 12;

/** Seconds a piston's lane is lit before it fires, and seconds its head stays out. */
export const PISTON_WARN = 0.9;
export const PISTON_OUT = 0.45;

/** Seconds a hit stays yours: a fall within it is your knock-off. */
export const CREDIT_SECONDS = 3.5;

export const RESPAWN_SECONDS = 1;
export const SAFE_SECONDS = 1.5;

/** Height a respawning car drops from. */
export const DROP_HEIGHT = 12;

/** The same attacker cannot land twice inside the first window, nor anyone inside the second. */
export const HIT_LOCK_SAME = 0.4;
export const HIT_LOCK_ANY = 0.12;

/**
 * A juggle: every blow on a car that has not had its wheels on the floor for
 * `JUGGLE_FORGET` seconds since the blow before is one more link. A link stuns
 * for this share of the one before, and lifts this share as high, down to what
 * `JUGGLE_MOST` links leave, so a car that is being chained is down and
 * driving sooner each time. No juggle outlasts `REEL_SECONDS` without a blow.
 */
export const JUGGLE_FORGET = 1;
export const JUGGLE_STUN = 0.75;
export const JUGGLE_LIFT = 0.75;
export const JUGGLE_MOST = 3;
export const REEL_SECONDS = 5;

/**
 * A rebound: a car that meets something solid within `REBOUND_SECONDS` of a
 * basic attack and loses this much speed to it hands whoever threw it their
 * attack back after a beat. One blow pays once, and each link of a juggle
 * waits this many times longer than the one before, so a chain off the walls
 * runs out on its own.
 */
export const REBOUND_SPEED = 3;
export const REBOUND_SECONDS = 0.9;
export const REBOUND_READY = 0.1;
export const REBOUND_SLOWS = 2;

/** Seconds a handed-back attack has to be thrown in before the chain is dropped. */
export const COMBO_SECONDS = 1.5;

/** Power cubes: seconds before the first, seconds between cubes on one pad, the beam before each. */
export const CUBES_AT = 4;
export const CUBE_EVERY = 11;
export const CUBE_BEAM = 1.5;
export const PICKUP_RADIUS = 2.1;

export const SEND_HZ = 20;
export const BOT_SEND_HZ = 20;
export const FALLBACK_MS = 5000;

/** Longest frame the sim will swallow (seconds). */
export const MAX_DT = 1 / 15;

/** Bot names, by seat. */
export const BOTS = ["Mirage", "Zest", "Onyx", "Rusty", "Chalk", "Kiko", "Ember"] as const;
