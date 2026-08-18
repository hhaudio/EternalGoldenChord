// ============================================================
// ETERNAL GOLDEN CHORD
// Continuous listener-position prototype
// Stable speaker <-> oscillator assignments
// ============================================================


// ------------------------------------------------------------
// HARMONY SETTINGS
// ------------------------------------------------------------

const START_FREQUENCY = 220.0;

const INTERVALS = [
   1200,
    700,
    500,
   -500,
   -700,
  -1200
];

const MAX_DETUNE_CENTS = 15;

const MIN_FREQUENCY = 55;
const MAX_FREQUENCY = 1760;


// ------------------------------------------------------------
// MOVEMENT / AMPLITUDE SETTINGS
// ------------------------------------------------------------

let WALK_SPEED = 0.65;

// UI corridor display
const UI_VISIBLE_SPEAKERS_EACH_SIDE = 5;
const UI_SPEAKER_SPACING_PX = 120;

const MAX_GAIN = 0.08;

// Physical spacing between neighboring speakers.
const SPEAKER_SPACING_METERS = 2.0;

// Approximate speed of sound in air at room temperature.
const SPEED_OF_SOUND = 343.0;

// Controls how quickly the direct sound falls off with distance.
// Smaller values make the hallway carry sound farther.
const DISTANCE_POWER = 0.7;

// Prevents the attenuation equation from exploding at zero distance.
// Think of this as the minimum effective acoustic distance.
const MIN_DISTANCE_METERS = 1.0;

// Stereo spread: distance from center needed to reach full left/right.
const PAN_DISTANCE_METERS = 6.0;

// FIRST-ORDER HALLWAY REFLECTION MODEL
const HALLWAY_WIDTH_METERS = 3.0;
const HALLWAY_HEIGHT_METERS = 3.0;
const SPEAKER_HEIGHT_METERS = 1.5;
const LISTENER_HEIGHT_METERS = 1.5;

let WALL_REFLECTION = 0.75;
let FLOOR_REFLECTION = 0.60;
let CEILING_REFLECTION = 0.55;

// ============================================================
// DIRECT SOUND / CONE DIRECTIVITY — EDIT THESE
// ============================================================
//
// Assumption for this prototype:
// each speaker cone faces perpendicular to the hallway,
// toward the listener's walking line.
//
// DIRECT_LISTENER_OFFSET_METERS is the perpendicular distance
// from the speaker baffle to the listener path.
//
// DIRECTIVITY_HALF_ANGLE_DEGREES:
//   angle from the speaker axis where direct sound reaches zero.
//
// DIRECTIVITY_POWER:
//   shapes how sharply the direct sound concentrates around the axis.
//   1 = broad/soft; larger values = tighter "window".
//
// REAR_DIRECT_GAIN:
//   residual direct sound outside the front lobe.
//
let DIRECT_LISTENER_OFFSET_METERS = 2.0;
let DIRECTIVITY_HALF_ANGLE_DEGREES = 70.0;
let DIRECTIVITY_POWER = 2.5;
let REAR_DIRECT_GAIN = 0.015;


// ============================================================
// GLOBAL LATE REVERB — EDIT THESE
// ============================================================
//
// This is deliberately subtle. Early reflections carry geometry;
// this shared feedback-delay network supplies the dense late room tail.
//
// LATE_REVERB_SEND:
//   how much of each speaker excites the shared room field.
//
// LATE_REVERB_FEEDBACK:
//   tail length / persistence. Keep below 1.
//
// LATE_REVERB_DAMPING_HZ:
//   low-pass damping inside the feedback loops.
//
// LATE_REVERB_OUTPUT_GAIN:
//   overall level of the shared late field.
//
let LATE_REVERB_SEND = 0.08;
let LATE_REVERB_FEEDBACK = 0.78;
let LATE_REVERB_DAMPING_HZ = 4200;
let LATE_REVERB_OUTPUT_GAIN = 0.22;

// Four unequal delay times make a small stereo feedback-delay network.
const LATE_REVERB_DELAY_TIMES = [
  0.071,
  0.089,
  0.113,
  0.137
];

// ============================================================
// EDIT THIS TO CHANGE THE INDIVIDUAL SPEAKER RENDERING RADIUS
// ============================================================
//
// Speakers farther than this many meters from the listener are not
// individually rendered.
//
// At 2 m spacing:
//   20 m radius  ~= 21 active speakers total
//   50 m radius  ~= 51 active speakers total
//  100 m radius  ~= 101 active speakers total
//
// This is intentionally a COMPUTATIONAL radius, not an assertion that
// sound becomes physically inaudible at this distance.
//
const SPEAKER_RADIUS_METERS = 50.0;

// Small boundary fade zone so a speaker does not suddenly disappear exactly
// at SPEAKER_RADIUS_METERS.
const RADIUS_FADE_METERS = 10.0;

// Maximum delay buffer needed for any individually rendered direct path.
// Add a little margin beyond the outer fade boundary.
const MAX_REFLECTION_EXTRA_METERS = Math.max(
  HALLWAY_WIDTH_METERS,
  SPEAKER_HEIGHT_METERS + LISTENER_HEIGHT_METERS,
  (HALLWAY_HEIGHT_METERS - SPEAKER_HEIGHT_METERS) +
    (HALLWAY_HEIGHT_METERS - LISTENER_HEIGHT_METERS)
);

const MAX_PROPAGATION_DELAY_SECONDS =
  (
    SPEAKER_RADIUS_METERS +
    RADIUS_FADE_METERS +
    MAX_REFLECTION_EXTRA_METERS +
    5.0
  ) / SPEED_OF_SOUND;

// Smooth parameter changes.
const GAIN_SMOOTHING = 0.03;
const DELAY_SMOOTHING = 0.03;
const PAN_SMOOTHING = 0.03;


// ------------------------------------------------------------
// SIMPLE DETERMINISTIC 32-BIT LFSR
// ------------------------------------------------------------

let lfsrState = 0x12345678;

function nextLFSR() {
  const bit =
    ((lfsrState >>> 0) ^
     (lfsrState >>> 1) ^
     (lfsrState >>> 21) ^
     (lfsrState >>> 31)) & 1;

  lfsrState = ((lfsrState >>> 1) | (bit << 31)) >>> 0;

  return lfsrState;
}

function random01() {
  return nextLFSR() / 0xFFFFFFFF;
}

function chooseInterval() {
  const r = random01();
  const index = Math.floor(r * INTERVALS.length);
  return INTERVALS[index];
}

function chooseDetune() {
  return (random01() * 2.0 - 1.0) * MAX_DETUNE_CENTS;
}


// ------------------------------------------------------------
// PITCH MATH
// ------------------------------------------------------------

function centsToFrequency(cents) {
  return START_FREQUENCY * Math.pow(2, cents / 1200);
}


// ------------------------------------------------------------
// SPEAKER / HARMONY STORAGE
// ------------------------------------------------------------

const speakers = [
  {
    index: 0,
    cents: 0,
    frequency: START_FREQUENCY,
    interval: 0,
    detune: 0
  }
];

function generateNextSpeaker() {
  const previous = speakers[speakers.length - 1];

  const interval = chooseInterval();
  const detune = chooseDetune();

  let cents = previous.cents + interval + detune;
  let frequency = centsToFrequency(cents);

  while (frequency > MAX_FREQUENCY) {
    cents -= 1200;
    frequency = centsToFrequency(cents);
  }

  while (frequency < MIN_FREQUENCY) {
    cents += 1200;
    frequency = centsToFrequency(cents);
  }

  const speaker = {
    index: speakers.length,
    cents,
    frequency,
    interval,
    detune
  };

  speakers.push(speaker);
  return speaker;
}

function ensureSpeaker(index) {
  while (speakers.length <= index) {
    generateNextSpeaker();
  }

  return speakers[index];
}


// ------------------------------------------------------------
// WEB AUDIO
// ------------------------------------------------------------

let audioContext = null;

// Shared late-reverberation network.
// All speakers send a small amount into this one room field.
let lateReverbInput = null;
let lateReverbOutput = null;
let lateReverbNodes = [];

// Map:
// speaker index -> { osc, gain }
//
// This is the important change.
// A given speaker keeps the same oscillator while it remains active.
const activeVoices = new Map();

function createLateReverb() {
  lateReverbInput = audioContext.createGain();
  lateReverbOutput = audioContext.createGain();

  lateReverbInput.gain.value = 1.0;
  lateReverbOutput.gain.value = LATE_REVERB_OUTPUT_GAIN;

  const merger = audioContext.createChannelMerger(2);

  lateReverbNodes = LATE_REVERB_DELAY_TIMES.map(
    (delaySeconds, index) => {
      const delay = audioContext.createDelay(1.0);
      const damping = audioContext.createBiquadFilter();
      const feedback = audioContext.createGain();
      const outputGain = audioContext.createGain();

      delay.delayTime.value = delaySeconds;

      damping.type = "lowpass";
      damping.frequency.value = LATE_REVERB_DAMPING_HZ;
      damping.Q.value = 0.5;

      feedback.gain.value = LATE_REVERB_FEEDBACK;

      // Keep each line modest before summing.
      outputGain.gain.value = 0.25;

      lateReverbInput.connect(delay);

      delay.connect(damping);
      damping.connect(feedback);
      feedback.connect(delay);

      damping.connect(outputGain);

      // Alternate delay lines between L/R for decorrelation.
      outputGain.connect(
        merger,
        0,
        index % 2
      );

      return {
        delay,
        damping,
        feedback,
        outputGain
      };
    }
  );

  merger.connect(lateReverbOutput);
  lateReverbOutput.connect(audioContext.destination);
}


function createVoiceForSpeaker(speakerIndex) {
  const speaker = ensureSpeaker(speakerIndex);
  const osc = audioContext.createOscillator();
  const reverbSend = audioContext.createGain();

  reverbSend.gain.value = LATE_REVERB_SEND;

  function makePath(panValue = 0) {
    const delay = audioContext.createDelay(MAX_PROPAGATION_DELAY_SECONDS);
    const gain = audioContext.createGain();
    const panner = audioContext.createStereoPanner();

    gain.gain.value = 0;
    panner.pan.value = panValue;

    osc.connect(delay);
    delay.connect(gain);
    gain.connect(panner);
    panner.connect(audioContext.destination);

    return { delay, gain, panner };
  }

  const direct = makePath(0);
  const leftWall = makePath(-1);
  const rightWall = makePath(1);
  const floor = makePath(0);
  const ceiling = makePath(0);

  // One small send from the raw source into the shared late room field.
  osc.connect(reverbSend);
  reverbSend.connect(lateReverbInput);

  osc.type = "square";
  osc.frequency.value = speaker.frequency;
  osc.start();

  const voice = {
    osc,
    direct,
    leftWall,
    rightWall,
    floor,
    ceiling,
    reverbSend,
    speakerIndex
  };

  activeVoices.set(speakerIndex, voice);
  return voice;
}

function removeVoiceForSpeaker(speakerIndex) {
  const voice = activeVoices.get(speakerIndex);
  if (!voice) return;

  const now = audioContext.currentTime;
  const paths = [
    voice.direct,
    voice.leftWall,
    voice.rightWall,
    voice.floor,
    voice.ceiling
  ];

  for (const path of paths) {
    path.gain.gain.cancelScheduledValues(now);
    path.gain.gain.setTargetAtTime(0, now, GAIN_SMOOTHING);
  }

  setTimeout(() => {
    try { voice.osc.stop(); } catch (e) {}

    voice.osc.disconnect();
    voice.reverbSend.disconnect();

    for (const path of paths) {
      path.delay.disconnect();
      path.gain.disconnect();
      path.panner.disconnect();
    }
  }, 250);

  activeVoices.delete(speakerIndex);
}

// ------------------------------------------------------------
// LISTENER STATE
// ------------------------------------------------------------

let listenerPosition = 0.0;

// -1 = walking left
//  0 = stopped
// +1 = walking right
let movementDirection = 0;

let previousFrameTime = null;

// ------------------------------------------------------------
// PERFORMANCE MONITORING
// ------------------------------------------------------------
//
// Browsers do not expose true AudioWorklet/audio-thread CPU percentage for
// ordinary Web Audio graphs. These values are therefore useful proxies:
//
// - frame time / FPS: how much main-thread work the page is doing
// - active voices: size of the current audio graph
// - audio latency: browser-reported output timing
//
// "estimated frame load" is the fraction of a 60 Hz frame budget consumed
// by the JavaScript work performed inside our animation callback.

let smoothedFrameIntervalMs = 16.67;
let smoothedWorkTimeMs = 0;
let lastPerformanceUpdateMs = 0;


// ------------------------------------------------------------
// DISTANCE -> AMPLITUDE
// ------------------------------------------------------------

function amplitudeForDistanceMeters(distanceMeters) {
  const d = Math.max(distanceMeters, MIN_DISTANCE_METERS);

  return MAX_GAIN /
    Math.pow(d / MIN_DISTANCE_METERS, DISTANCE_POWER);
}

function delayForDistanceMeters(distanceMeters) {
  return distanceMeters / SPEED_OF_SOUND;
}

function panForRelativeMeters(relativeMeters) {
  // Speaker to the left -> negative pan.
  // Speaker to the right -> positive pan.
  // Clamp so distant speakers do not exceed Web Audio's [-1, +1] range.
  return Math.max(
    -1,
    Math.min(1, relativeMeters / PAN_DISTANCE_METERS)
  );
}

function directPathGeometry(longitudinalMeters) {
  // The speaker axis points from its baffle toward the listener's walking line.
  // longitudinalMeters is the listener's position along the hallway relative
  // to the speaker. DIRECT_LISTENER_OFFSET_METERS is the perpendicular offset.

  const perpendicular =
    Math.max(DIRECT_LISTENER_OFFSET_METERS, 0.001);

  const pathLength =
    Math.sqrt(
      longitudinalMeters * longitudinalMeters +
      perpendicular * perpendicular
    );

  const offAxisRadians =
    Math.atan2(
      Math.abs(longitudinalMeters),
      perpendicular
    );

  return {
    pathLength,
    offAxisRadians
  };
}

function coneDirectivityGain(offAxisRadians) {
  const halfAngleRadians =
    DIRECTIVITY_HALF_ANGLE_DEGREES *
    Math.PI / 180;

  if (offAxisRadians >= halfAngleRadians) {
    return REAR_DIRECT_GAIN;
  }

  // Map 0..halfAngle onto 0..pi/2 so cosine reaches zero
  // exactly at the chosen edge of the direct-sound window.
  const normalizedAngle =
    (offAxisRadians / halfAngleRadians) *
    (Math.PI / 2);

  const lobe =
    Math.pow(
      Math.max(0, Math.cos(normalizedAngle)),
      DIRECTIVITY_POWER
    );

  return REAR_DIRECT_GAIN +
    (1 - REAR_DIRECT_GAIN) * lobe;
}


function reflectedPathLength(longitudinalMeters, crossOffsetMeters) {
  return Math.sqrt(
    longitudinalMeters * longitudinalMeters +
    crossOffsetMeters * crossOffsetMeters
  );
}

function wallPathLength(longitudinalMeters) {
  return reflectedPathLength(longitudinalMeters, HALLWAY_WIDTH_METERS);
}

function floorPathLength(longitudinalMeters) {
  return reflectedPathLength(
    longitudinalMeters,
    SPEAKER_HEIGHT_METERS + LISTENER_HEIGHT_METERS
  );
}

function ceilingPathLength(longitudinalMeters) {
  const verticalOffset =
    (HALLWAY_HEIGHT_METERS - SPEAKER_HEIGHT_METERS) +
    (HALLWAY_HEIGHT_METERS - LISTENER_HEIGHT_METERS);

  return reflectedPathLength(longitudinalMeters, verticalOffset);
}



// ------------------------------------------------------------
// AUDIO UPDATE
// ------------------------------------------------------------

function updateAudio() {
  if (!audioContext) return;

  const now = audioContext.currentTime;

  // Convert physical radius to speaker indices.
  // We search through the outer fade zone as well.
  const searchRadiusMeters =
    SPEAKER_RADIUS_METERS + RADIUS_FADE_METERS;

  const searchRadiusSpeakers =
    Math.ceil(
      searchRadiusMeters / SPEAKER_SPACING_METERS
    );

  const firstSpeaker =
    Math.max(
      0,
      Math.floor(listenerPosition) - searchRadiusSpeakers
    );

  const lastSpeaker =
    Math.ceil(listenerPosition) + searchRadiusSpeakers;

  const desiredSpeakers = new Set();

  for (
    let speakerIndex = firstSpeaker;
    speakerIndex <= lastSpeaker;
    speakerIndex++
  ) {
    const speaker = ensureSpeaker(speakerIndex);

    const relativeSpeakerUnits =
      speakerIndex - listenerPosition;

    const relativeMeters =
      relativeSpeakerUnits * SPEAKER_SPACING_METERS;

    const distanceMeters =
      Math.abs(relativeMeters);

    // Outside the outer fade boundary: do not render this speaker.
    if (
      distanceMeters >
      SPEAKER_RADIUS_METERS + RADIUS_FADE_METERS
    ) {
      continue;
    }

    let voice = activeVoices.get(speakerIndex);

    if (!voice) {
      voice = createVoiceForSpeaker(speakerIndex);
    }

    desiredSpeakers.add(speakerIndex);

    let amplitude =
      amplitudeForDistanceMeters(distanceMeters);

    // --------------------------------------------------------
    // RADIUS EDGE FADE
    // --------------------------------------------------------
    //
    // Full direct-path level through SPEAKER_RADIUS_METERS.
    // Then smoothly fade to zero across RADIUS_FADE_METERS.
    //
    // This keeps the computational cutoff from producing a hard jump.
    //
    if (distanceMeters > SPEAKER_RADIUS_METERS) {
      const fadePosition =
        (distanceMeters - SPEAKER_RADIUS_METERS) /
        RADIUS_FADE_METERS;

      // Equal-ish smoothstep fade: 1 at inner edge, 0 at outer edge.
      const t = Math.max(0, Math.min(1, fadePosition));
      const smoothFade =
        1 - (t * t * (3 - 2 * t));

      amplitude *= smoothFade;
    }

    const directGeometry =
      directPathGeometry(relativeMeters);

    const directPath =
      directGeometry.pathLength;

    const directivityGain =
      coneDirectivityGain(
        directGeometry.offAxisRadians
      );

    const wallPath = wallPathLength(distanceMeters);
    const floorPath = floorPathLength(distanceMeters);
    const ceilingPath = ceilingPathLength(distanceMeters);

    const edgeFade =
      amplitude /
      Math.max(amplitudeForDistanceMeters(distanceMeters), 1e-12);

    voice.osc.frequency.setValueAtTime(speaker.frequency, now);

    // Direct
    voice.direct.delay.delayTime.setTargetAtTime(
      delayForDistanceMeters(directPath), now, DELAY_SMOOTHING
    );
    const directAmplitude =
      amplitudeForDistanceMeters(directPath) *
      directivityGain *
      edgeFade;

    voice.direct.gain.gain.setTargetAtTime(
      directAmplitude,
      now,
      GAIN_SMOOTHING
    );
    voice.direct.panner.pan.setTargetAtTime(
      panForRelativeMeters(relativeMeters), now, PAN_SMOOTHING
    );

    // Left + right wall reflections
    const wallGain =
      amplitudeForDistanceMeters(wallPath) *
      WALL_REFLECTION *
      edgeFade;

    const wallDelay = delayForDistanceMeters(wallPath);

    voice.leftWall.delay.delayTime.setTargetAtTime(
      wallDelay, now, DELAY_SMOOTHING
    );
    voice.leftWall.gain.gain.setTargetAtTime(
      wallGain, now, GAIN_SMOOTHING
    );

    voice.rightWall.delay.delayTime.setTargetAtTime(
      wallDelay, now, DELAY_SMOOTHING
    );
    voice.rightWall.gain.gain.setTargetAtTime(
      wallGain, now, GAIN_SMOOTHING
    );

    // Floor reflection
    voice.floor.delay.delayTime.setTargetAtTime(
      delayForDistanceMeters(floorPath), now, DELAY_SMOOTHING
    );
    voice.floor.gain.gain.setTargetAtTime(
      amplitudeForDistanceMeters(floorPath) *
        FLOOR_REFLECTION *
        edgeFade,
      now,
      GAIN_SMOOTHING
    );

    // Ceiling reflection
    voice.ceiling.delay.delayTime.setTargetAtTime(
      delayForDistanceMeters(ceilingPath), now, DELAY_SMOOTHING
    );
    voice.ceiling.gain.gain.setTargetAtTime(
      amplitudeForDistanceMeters(ceilingPath) *
        CEILING_REFLECTION *
        edgeFade,
      now,
      GAIN_SMOOTHING
    );
  }

  // Remove speakers that are fully outside the radius + fade zone.
  for (const speakerIndex of activeVoices.keys()) {
    if (!desiredSpeakers.has(speakerIndex)) {
      removeVoiceForSpeaker(speakerIndex);
    }
  }
}

// ------------------------------------------------------------
// DISPLAY
// ------------------------------------------------------------

function updateCorridorUI() {
  const corridor = document.querySelector("#corridor");
  const listener = document.querySelector("#listener");

  // Remove old speaker UI nodes.
  corridor
    .querySelectorAll(".speaker")
    .forEach(node => node.remove());

  const corridorWidth =
    corridor.clientWidth || window.innerWidth;

  const centerX =
    corridorWidth / 2;

  const nearestIndex =
    Math.round(listenerPosition);

  const fractionalOffset =
    listenerPosition - nearestIndex;

  for (
    let offset = -UI_VISIBLE_SPEAKERS_EACH_SIDE;
    offset <= UI_VISIBLE_SPEAKERS_EACH_SIDE;
    offset++
  ) {
    const speakerIndex =
      nearestIndex + offset;

    if (speakerIndex < 0) {
      continue;
    }

    const speaker =
      ensureSpeaker(speakerIndex);

    const relativeSpeakerUnits =
      speakerIndex - listenerPosition;

    const x =
      centerX +
      relativeSpeakerUnits * UI_SPEAKER_SPACING_PX;

    // Skip UI nodes far outside the viewport.
    if (x < -100 || x > corridorWidth + 100) {
      continue;
    }

    const node =
      document.createElement("div");

    node.className = "speaker";
    node.style.left = `${x}px`;

    node.innerHTML =
      `<div class="speaker-icon">⊙</div>
       <div class="speaker-frequency">${speaker.frequency.toFixed(2)} Hz</div>`;

    corridor.appendChild(node);
  }

  // Listener stays visually centered while the speaker field moves.
  listener.style.left =
    `${centerX}px`;

  document.querySelector("#listener-position").textContent =
    `listener ${listenerPosition.toFixed(3)}`;
}


function updateDisplay() {
  updateCorridorUI();

  const leftSpeaker =
    Math.floor(listenerPosition);

  const rightSpeaker =
    leftSpeaker + 1;

  const fraction =
    listenerPosition - leftSpeaker;

  document.querySelector("#readout").textContent =
`Listener position: ${listenerPosition.toFixed(3)}
Position meters:  ${(listenerPosition * SPEAKER_SPACING_METERS).toFixed(2)} m

Left speaker:     ${leftSpeaker}
Right speaker:    ${rightSpeaker}
Between speakers: ${(fraction * 100).toFixed(1)}%

Movement: ${
  movementDirection < 0
    ? "LEFT"
    : movementDirection > 0
      ? "RIGHT"
      : "STOPPED"
}

Active voices: ${activeVoices.size}

Individual speaker radius: ${SPEAKER_RADIUS_METERS.toFixed(1)} m
Radius fade zone:          ${RADIUS_FADE_METERS.toFixed(1)} m

Hallway width:             ${HALLWAY_WIDTH_METERS.toFixed(1)} m
Hallway height:            ${HALLWAY_HEIGHT_METERS.toFixed(1)} m
Wall reflection:           ${WALL_REFLECTION.toFixed(2)}
Floor reflection:          ${FLOOR_REFLECTION.toFixed(2)}
Ceiling reflection:        ${CEILING_REFLECTION.toFixed(2)}

Direct half-angle:         ${DIRECTIVITY_HALF_ANGLE_DEGREES.toFixed(1)} deg
Directivity power:         ${DIRECTIVITY_POWER.toFixed(2)}
Listener offset:           ${DIRECT_LISTENER_OFFSET_METERS.toFixed(2)} m

Late reverb send:          ${LATE_REVERB_SEND.toFixed(3)}
Late reverb feedback:      ${LATE_REVERB_FEEDBACK.toFixed(2)}
Late reverb damping:       ${LATE_REVERB_DAMPING_HZ.toFixed(0)} Hz`;
}


function updatePerformanceDisplay(timeMs) {
  // Update the text a few times per second rather than every frame.
  if (timeMs - lastPerformanceUpdateMs < 250) {
    return;
  }

  lastPerformanceUpdateMs = timeMs;

  const fps =
    smoothedFrameIntervalMs > 0
      ? 1000 / smoothedFrameIntervalMs
      : 0;

  const frameBudgetMs = 1000 / 60;

  const estimatedFrameLoad =
    Math.min(
      999,
      (smoothedWorkTimeMs / frameBudgetMs) * 100
    );

  const baseLatencyMs =
    audioContext && Number.isFinite(audioContext.baseLatency)
      ? audioContext.baseLatency * 1000
      : null;

  const outputLatencyMs =
    audioContext && Number.isFinite(audioContext.outputLatency)
      ? audioContext.outputLatency * 1000
      : null;

  const audioState =
    audioContext
      ? audioContext.state
      : "not started";

  document.querySelector("#performance").textContent =
`Performance monitor
-------------------
Audio state:          ${audioState}
Active speakers:      ${activeVoices.size}
Frame rate:           ${fps.toFixed(1)} fps
JS work / frame:      ${smoothedWorkTimeMs.toFixed(2)} ms
Est. frame load:      ${estimatedFrameLoad.toFixed(1)}% of 60 Hz budget
Base audio latency:   ${baseLatencyMs === null ? "n/a" : baseLatencyMs.toFixed(2) + " ms"}
Output audio latency: ${outputLatencyMs === null ? "n/a" : outputLatencyMs.toFixed(2) + " ms"}

Note: browsers do not expose true Web Audio DSP CPU %.`;
}


// ------------------------------------------------------------
// ANIMATION LOOP
// ------------------------------------------------------------

function animationFrame(timeMs) {
  const workStartMs = performance.now();

  const timeSeconds =
    timeMs / 1000;

  if (previousFrameTime === null) {
    previousFrameTime =
      timeSeconds;
  }

  const deltaTime =
    timeSeconds - previousFrameTime;

  previousFrameTime =
    timeSeconds;

  const frameIntervalMs =
    deltaTime * 1000;

  // Exponential smoothing keeps the readout readable.
  if (frameIntervalMs > 0 && frameIntervalMs < 1000) {
    smoothedFrameIntervalMs =
      smoothedFrameIntervalMs * 0.9 +
      frameIntervalMs * 0.1;
  }

  if (movementDirection !== 0) {
    listenerPosition +=
      movementDirection *
      WALK_SPEED *
      deltaTime;

    if (listenerPosition < 0) {
      listenerPosition = 0;
    }
  }

  updateAudio();
  updateDisplay();

  const workTimeMs =
    performance.now() - workStartMs;

  smoothedWorkTimeMs =
    smoothedWorkTimeMs * 0.9 +
    workTimeMs * 0.1;

  updatePerformanceDisplay(timeMs);

  requestAnimationFrame(animationFrame);
}



// ------------------------------------------------------------
// LIVE PARAMETER CONTROLS
// ------------------------------------------------------------

function updateLateReverbParameters() {
  if (!audioContext) return;

  const now = audioContext.currentTime;

  if (lateReverbOutput) {
    lateReverbOutput.gain.setTargetAtTime(
      LATE_REVERB_OUTPUT_GAIN,
      now,
      0.03
    );
  }

  for (const node of lateReverbNodes) {
    node.feedback.gain.setTargetAtTime(
      LATE_REVERB_FEEDBACK,
      now,
      0.03
    );

    node.damping.frequency.setTargetAtTime(
      LATE_REVERB_DAMPING_HZ,
      now,
      0.03
    );
  }
}

function updateExistingReverbSends() {
  if (!audioContext) return;

  const now = audioContext.currentTime;

  for (const voice of activeVoices.values()) {
    voice.reverbSend.gain.setTargetAtTime(
      LATE_REVERB_SEND,
      now,
      0.03
    );
  }
}

function bindSlider(
  sliderId,
  valueId,
  getValue,
  setValue,
  formatter,
  afterChange = null
) {
  const slider = document.querySelector(sliderId);
  const valueLabel = document.querySelector(valueId);

  slider.value = getValue();

  function refreshLabel() {
    valueLabel.textContent = formatter(getValue());
  }

  slider.addEventListener("input", () => {
    setValue(Number(slider.value));
    refreshLabel();

    if (afterChange) {
      afterChange();
    }
  });

  refreshLabel();
}

function setupParameterControls() {
  bindSlider(
    "#walk-speed",
    "#walk-speed-value",
    () => WALK_SPEED,
    value => { WALK_SPEED = value; },
    value => `${value.toFixed(2)} sp/s`
  );

  bindSlider(
    "#direct-offset",
    "#direct-offset-value",
    () => DIRECT_LISTENER_OFFSET_METERS,
    value => { DIRECT_LISTENER_OFFSET_METERS = value; },
    value => `${value.toFixed(2)} m`
  );

  bindSlider(
    "#direct-angle",
    "#direct-angle-value",
    () => DIRECTIVITY_HALF_ANGLE_DEGREES,
    value => { DIRECTIVITY_HALF_ANGLE_DEGREES = value; },
    value => `${value.toFixed(0)}°`
  );

  bindSlider(
    "#direct-power",
    "#direct-power-value",
    () => DIRECTIVITY_POWER,
    value => { DIRECTIVITY_POWER = value; },
    value => value.toFixed(1)
  );

  bindSlider(
    "#rear-gain",
    "#rear-gain-value",
    () => REAR_DIRECT_GAIN,
    value => { REAR_DIRECT_GAIN = value; },
    value => value.toFixed(3)
  );

  bindSlider(
    "#wall-reflection",
    "#wall-reflection-value",
    () => WALL_REFLECTION,
    value => { WALL_REFLECTION = value; },
    value => value.toFixed(2)
  );

  bindSlider(
    "#floor-reflection",
    "#floor-reflection-value",
    () => FLOOR_REFLECTION,
    value => { FLOOR_REFLECTION = value; },
    value => value.toFixed(2)
  );

  bindSlider(
    "#ceiling-reflection",
    "#ceiling-reflection-value",
    () => CEILING_REFLECTION,
    value => { CEILING_REFLECTION = value; },
    value => value.toFixed(2)
  );

  bindSlider(
    "#reverb-send",
    "#reverb-send-value",
    () => LATE_REVERB_SEND,
    value => { LATE_REVERB_SEND = value; },
    value => value.toFixed(3),
    updateExistingReverbSends
  );

  bindSlider(
    "#reverb-feedback",
    "#reverb-feedback-value",
    () => LATE_REVERB_FEEDBACK,
    value => { LATE_REVERB_FEEDBACK = value; },
    value => value.toFixed(3),
    updateLateReverbParameters
  );

  bindSlider(
    "#reverb-damping",
    "#reverb-damping-value",
    () => LATE_REVERB_DAMPING_HZ,
    value => { LATE_REVERB_DAMPING_HZ = value; },
    value => `${value.toFixed(0)} Hz`,
    updateLateReverbParameters
  );

  bindSlider(
    "#reverb-output",
    "#reverb-output-value",
    () => LATE_REVERB_OUTPUT_GAIN,
    value => { LATE_REVERB_OUTPUT_GAIN = value; },
    value => value.toFixed(2),
    updateLateReverbParameters
  );
}

setupParameterControls();


// ------------------------------------------------------------
// BUTTONS
// ------------------------------------------------------------

document
  .querySelector("#start")
  .onclick =
  async () => {

    if (!audioContext) {
      audioContext =
        new AudioContext();

      createLateReverb();
    }

    await audioContext.resume();

    updateAudio();
  };


function beginWalking(direction, button) {
  movementDirection = direction;
  button.classList.add("walking");
}

function stopWalking(button = null) {
  movementDirection = 0;

  document
    .querySelector("#walk-left")
    .classList.remove("walking");

  document
    .querySelector("#walk-right")
    .classList.remove("walking");

  if (button) {
    button.classList.remove("walking");
  }
}

function bindHoldButton(selector, direction) {
  const button = document.querySelector(selector);

  const start = event => {
    event.preventDefault();
    beginWalking(direction, button);
  };

  const stop = event => {
    event.preventDefault();
    stopWalking(button);
  };

  button.addEventListener("pointerdown", start);
  button.addEventListener("pointerup", stop);
  button.addEventListener("pointercancel", stop);
  button.addEventListener("pointerleave", stop);
}

bindHoldButton("#walk-left", -1);
bindHoldButton("#walk-right", 1);


// Keyboard also behaves as hold-to-walk.
window.addEventListener("keydown", event => {
  if (event.repeat) return;

  if (event.key === "ArrowLeft") {
    movementDirection = -1;
  }

  if (event.key === "ArrowRight") {
    movementDirection = 1;
  }
});

window.addEventListener("keyup", event => {
  if (
    event.key === "ArrowLeft" ||
    event.key === "ArrowRight"
  ) {
    movementDirection = 0;
  }
});


// ------------------------------------------------------------
// START UPDATE LOOP
// ------------------------------------------------------------

updateDisplay();
updatePerformanceDisplay(performance.now());
requestAnimationFrame(animationFrame);


window.addEventListener("resize", () => {
  updateCorridorUI();
});
