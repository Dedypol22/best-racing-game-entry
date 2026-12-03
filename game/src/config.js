// config.js — every tuning number for SLIPSTREAM SURGE in one place:
// field size, fixed sim step, surge/drift constants, race rules, HUD layout.
export const FIELD_W = 1280;
export const FIELD_H = 720;
export const STEP = 1 / 60;               // deterministic fixed-step sim, 60 Hz
export const KMH_PER_UNIT = 0.92;         // world units/sec -> km/h readout

// SLIPSTREAM SURGE: draft in the cone behind a rival to fill the meter,
// spend a full meter for a burst of top speed + acceleration.
export const SURGE_CONE_DIST = 110;       // max gap behind a rival to draft
export const SURGE_CONE_ANGLE = 0.38;     // half-angle of the draft cone (rad)
export const SURGE_FILL_RATE = 0.34;      // meter per second while drafting
export const SURGE_DRAIN_RATE = 0.02;     // slow decay when not drafting
export const SURGE_TIME = 2.4;            // seconds of boost per spend
export const SURGE_TOP_MULT = 1.24;       // top-speed multiplier while surging
export const SURGE_ACCEL_MULT = 1.85;     // acceleration multiplier while surging
export const SURGE_MIN_SPEED = 120;       // drafting only counts above this speed

// Drift: brake + steer at speed breaks traction; a clean exit pays a boost.
export const DRIFT_MIN_SPEED = 110;
export const DRIFT_GRIP_MULT = 0.32;      // lateral grip while drifting
export const DRIFT_TURN_MULT = 1.55;      // heading rotation while drifting
export const DRIFT_BOOST_TIME = 1.1;      // seconds of boost after a clean exit
export const DRIFT_BOOST_ACCEL = 150;
export const DRIFT_MIN_TIME = 0.45;       // shortest drift that earns the boost

// Surface + walls.
export const OFFTRACK_DRAG = 1.9;         // extra deceleration off the road
export const OFFTRACK_TOP_MULT = 0.42;    // top-speed cap on grass/gravel
export const WALL_MARGIN = 26;            // barrier distance past the road edge
export const SCRAPE_SPEED_LOSS = 0.55;    // speed kept after a wall scrape

// Race rules.
export const RACE_LAPS = 3;               // Grand Prix laps
export const FIELD_SIZE = 8;              // player + 7 AI
export const SECTOR_COUNT = 4;            // sector gates a lap must pass in order
export const CHAMP_POINTS = [10, 6, 4, 3, 2, 1]; // championship points, P1..P6
export const FALSE_START_HOLD = 1.6;      // seconds held for jumping the lights
export const LIGHT_INTERVAL = 0.55;       // seconds between start lights (snappy start)
export const RUBBER_BAND_MAX = 0.06;      // capped AI catch-up, keeps field close

// Opening hook: coaching toasts in the first seconds of a race.
export const TOAST_DRAFT_HINT = 'Draft a rival to charge SURGE';
export const TOAST_BRAKE_HINT = 'Brake in the green window for BRAKE BOOST';
export const TOAST_PIT_HINT = 'Tires worn? Pit lane refits beside the start';

// Camera + feel.
export const CAM_LOOKAHEAD = 0.55;        // seconds of velocity lookahead
export const CAM_ZOOM_FAST = 0.8;         // slight zoom-out at top speed
export const SHAKE_TIME = 0.28;           // screen shake after a scrape

// BRAKE WINDOW + thermal (v3): every braking zone before a corner has a
// green window around the 150/75 boards. Start braking inside it and the
// corner exit pays a BRAKE BOOST; brake late/hard near the apex and the
// brakes heat up until they fade.
export const BRAKE_WINDOW_FAR = 190;      // window opens this far before the corner (units)
export const BRAKE_WINDOW_NEAR = 70;      // window closes this far before the corner
export const BRAKE_APPROACH_RANGE = 260;  // HUD approach bar length (units)
export const BRAKE_BOOST_TIME = 1.4;      // seconds of boost after a window hit
export const BRAKE_BOOST_ACCEL = 105;     // extra acceleration while boosting
export const BRAKE_BOOST_TOP_MULT = 1.12; // top-speed multiplier while boosting
export const BRAKE_HEAT_LATE_RATE = 115;  // thermal per second braking late near the apex
export const BRAKE_HEAT_WINDOW_RATE = 10; // thermal per second braking inside the window
export const BRAKE_HEAT_CRUISE_RATE = 5;  // thermal per second braking anywhere else
export const BRAKE_COOL_RATE = 7;         // thermal shed per second off the brakes at speed
export const BRAKE_FADE_START = 55;       // thermal where fade begins
export const BRAKE_FADE_MAX_LOSS = 0.45;  // brake force lost at 100 thermal

// DIRTY AIR (v3): the slipstream is two-sided. Drafting on a straight
// charges surge; following a rival closely through a corner costs grip.
export const DIRTY_AIR_DIST = 88;         // max gap for dirty air to bite
export const DIRTY_AIR_CURV = 0.0028;     // curvature that counts as "in a corner"
export const DIRTY_AIR_GRIP_MULT = 0.82;  // grip kept in dirty air
export const DIRTY_AIR_TURN_MULT = 0.9;   // steering kept in dirty air

// PHOTO FINISH (v3): a P1–P2 margin under this is called a photo finish.
export const PHOTO_FINISH_MARGIN = 0.1;   // seconds

export const MODES = {
  grandprix: { id: 'grandprix', name: 'Grand Prix', laps: RACE_LAPS, rivals: 7 },
  championship: { id: 'championship', name: 'Championship', laps: RACE_LAPS, rivals: 7, rounds: 6 },
  timetrial: { id: 'timetrial', name: 'Time Trial', laps: 99, rivals: 0 },
};
