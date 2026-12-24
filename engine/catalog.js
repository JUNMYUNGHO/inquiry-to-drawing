/**
 * Example product family: a forced-convection drying oven that is built to order.
 *
 * Every limit, coefficient and price in this file was made up for this demo. None of them
 * comes from a real company. Prices are in "credits" instead of a currency, so nobody can
 * take them for a price list. Replace the whole file with your own design standard before
 * you use the output for real work.
 */
export const PRODUCT = { code: 'OV', name: 'Forced-convection drying oven' };

/** Usable inside size in millimetres: [smallest, largest]. */
export const SIZE_LIMITS = {
  inner_width_mm: [250, 1250],
  inner_depth_mm: [250, 1000],
  inner_height_mm: [250, 1600],
};
export const SIZE_STEP = 10;

/** Outside this range a stated size is more likely a wrong unit than a real request. */
export const PLAUSIBLE_SIZE = [100, 4000];
/** One side this many times longer than another also points to a wrong unit. */
export const PLAUSIBLE_RATIO = 6;
/** Stated volume and stated size may differ by this share before we ask. */
export const VOLUME_TOLERANCE = 0.1;

/** Width : depth : height used when the customer gives only a volume. */
export const PROPORTION = [1, 0.9, 1.2];
/** Drawn until the customer names a size or a temperature. Always marked as not confirmed. */
export const ASSUMED = { capacity_l: 120, temp_c: 200 };

/** Each class covers requests up to `max` °C and sets the wall thickness in mm. */
export const TEMP_CLASSES = [
  { max: 100, insulation: 60 },
  { max: 200, insulation: 80 },
  { max: 300, insulation: 100 },
];

export const BUILD = {
  doorThickness: 60,
  handleDepth: 45,
  rearDuct: 100,
  controlPanel: 180,
  feet: 40,
  casters: 110,
  ventRadius: 30,
  ventHeight: 40,
};

export const DOOR = { doubleOver: 900, singleUnder: 600, autoDoubleOver: 800 };
export const SHELF = { pitch: 80, most: 12, included: 1 };
export const QUANTITY = [1, 20];

/** The largest heater that still runs on a single-phase 220 V supply. */
export const SINGLE_PHASE_LIMIT_KW = 4;

/** Free space needed on both sides together when the unit goes through a doorway. */
export const DOORWAY_CLEARANCE = 20;

export const heaterKw = (volumeL, classMax) => Math.round((0.5 + volumeL * 0.012 * (classMax / 300)) * 10) / 10;

/** Invented prices in invented money. */
export const PRICES = {
  currency: 'credits',
  base: 500,
  perLitre: 2,
  classFactor: { 100: 0.85, 200: 1, 300: 1.25 },
  sus316lFactor: 0.2,
  doubleDoor: 80,
  window: 60,
  extraShelf: 15,
  controller: { basic: 0, program: 140, touch: 320 },
  casters: 40,
  cable_port: 30,
  recorder: 220,
  calibration_certificate: 100,
};
