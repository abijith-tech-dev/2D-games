/**
 * Level definitions for Bubble Jumper (1024x576 single-screen stage).
 * Every jump and gap is calibrated against player physics:
 *   gravity = 1450 px/s^2, jumpVy = -560 px/s (maxHeight ~108px, maxFlatJump ~195px).
 */
window.LEVELS = [
  {
    id: 1,
    name: "Bubble Basics",
    fullName: "1 · Bubble Basics",
    theme: "sunny",
    timeLimit: 90,
    maxBubbles: 10,
    bubbleDuration: 4.5,
    lives: 3,
    spawn: { x: 68, y: 420 },
    exit: { x: 905, y: 124, w: 46, h: 72 },
    platforms: [
      { id: "l1_start", type: "static", x: 28, y: 472, w: 190, h: 32 },
      { id: "l1_step", type: "static", x: 265, y: 424, w: 145, h: 28 },
      { id: "l1_mid", type: "static", x: 615, y: 424, w: 155, h: 28 },
      {
        id: "l1_mover",
        type: "moving",
        x: 345,
        y: 312,
        w: 125,
        h: 22,
        axis: "x",
        min: 345,
        max: 505,
        speed: 82
      },
      { id: "l1_rest", type: "static", x: 135, y: 262, w: 135, h: 26 },
      { id: "l1_exit", type: "static", x: 770, y: 196, w: 220, h: 32 }
    ],
    switches: [],
    hazards: [],
    gems: [
      { x: 335, y: 386 },
      { x: 512, y: 372 },
      { x: 690, y: 386 },
      { x: 202, y: 222 },
      { x: 702, y: 212 }
    ],
    checkpoints: [
      { x: 230, y: 234, w: 22, h: 28, spawn: { x: 210, y: 224 } }
    ],
    ghostHints: [
      { x: 476, y: 412, w: 72, h: 24, label: "Press E here!" }
    ],
    signs: [
      { x: 130, y: 410, text: "A / D to Move  •  SPACE to Jump" },
      { x: 512, y: 346, text: "Press E to create a Floating Bubble!" },
      { x: 485, y: 245, text: "Bubbles pop after 4.5s — keep climbing!" },
      { x: 878, y: 86, text: "Reach the Exit Portal!" }
    ]
  },

  {
    id: 2,
    name: "The Challenge",
    fullName: "2 · The Challenge",
    theme: "sunset",
    timeLimit: 95,
    maxBubbles: 6,
    bubbleDuration: 4.0,
    lives: 3,
    spawn: { x: 54, y: 438 },
    exit: { x: 912, y: 68, w: 46, h: 72 },
    platforms: [
      // Start & lower path
      { id: "l2_start", type: "static", x: 24, y: 492, w: 140, h: 30 },
      { id: "l2_midlow", type: "static", x: 375, y: 468, w: 155, h: 28 },
      { id: "l2_rightlow", type: "static", x: 660, y: 422, w: 155, h: 28 },

      // Switch 1 controlled lift & cyan energy bridge
      {
        id: "l2_lift",
        type: "moving",
        x: 865,
        y: 405,
        w: 115,
        h: 22,
        axis: "y",
        min: 260,
        max: 405,
        speed: 78,
        switchId: "sw_blue"
      },
      { id: "l2_highright", type: "static", x: 715, y: 258, w: 100, h: 24 },
      {
        id: "l2_bridge_blue",
        type: "switchPlatform",
        x: 530,
        y: 298,
        w: 135,
        h: 20,
        switchId: "sw_blue",
        activeWhen: true,
        color: "#06b6d4",
        label: "CYAN BRIDGE"
      },

      // Upper-left switch island
      { id: "l2_upperleft", type: "static", x: 45, y: 238, w: 170, h: 28 },

      // Switch 2 controlled gold bridge & security gate
      {
        id: "l2_bridge_gold",
        type: "switchPlatform",
        x: 415,
        y: 168,
        w: 120,
        h: 20,
        switchId: "sw_gold",
        activeWhen: true,
        color: "#f59e0b",
        label: "GOLD BRIDGE"
      },
      { id: "l2_exit", type: "static", x: 785, y: 140, w: 205, h: 30 },
      {
        id: "l2_gate",
        type: "switchPlatform",
        x: 785,
        y: 0,
        w: 22,
        h: 140,
        switchId: "sw_gold",
        activeWhen: false,
        isGate: true,
        color: "#f59e0b",
        label: "LOCKED"
      }
    ],
    switches: [
      {
        id: "sw_blue",
        x: 752,
        y: 404,
        w: 36,
        h: 18,
        color: "#06b6d4",
        label: "Lift & Bridge"
      },
      {
        id: "sw_gold",
        x: 92,
        y: 220,
        w: 36,
        h: 18,
        color: "#f59e0b",
        label: "Gate & Bridge"
      }
    ],
    hazards: [
      {
        id: "hz_1",
        x: 445,
        y: 442,
        r: 14,
        axis: "x",
        min: 392,
        max: 508,
        speed: 92
      },
      {
        id: "hz_2",
        x: 690,
        y: 225,
        r: 13,
        axis: "y",
        min: 192,
        max: 274,
        speed: 74
      },
      {
        id: "hz_3",
        x: 605,
        y: 150,
        r: 13,
        axis: "y",
        min: 102,
        max: 205,
        speed: 82
      }
    ],
    gems: [
      { x: 270, y: 432 },
      { x: 735, y: 372 },
      { x: 922, y: 215 },
      { x: 372, y: 212 },
      { x: 660, y: 112 }
    ],
    checkpoints: [
      { x: 178, y: 210, w: 22, h: 28, spawn: { x: 160, y: 200 } }
    ],
    ghostHints: [],
    signs: [
      { x: 105, y: 438, text: "Strict limit: 6 Bubbles!" },
      { x: 738, y: 344, text: "Step on Switches to power bridges!" },
      { x: 132, y: 186, text: "Flip Gold Switch to unlock Exit!" }
    ]
  },

  {
    id: 3,
    name: "Cloud Circuit",
    fullName: "3 · Cloud Circuit",
    theme: "sunset",
    timeLimit: 110,
    maxBubbles: 8,
    bubbleDuration: 3.8,
    lives: 3,
    spawn: { x: 54, y: 438 },
    exit: { x: 912, y: 68, w: 46, h: 72 },
    platforms: [
      { id: "l3_start", type: "static", x: 24, y: 492, w: 160, h: 30 },
      {
        id: "l3_mover_low",
        type: "moving",
        x: 225,
        y: 430,
        w: 110,
        h: 22,
        axis: "x",
        min: 225,
        max: 350,
        speed: 86
      },
      { id: "l3_mid", type: "static", x: 380, y: 372, w: 115, h: 24 },
      { id: "l3_rightlow", type: "static", x: 585, y: 420, w: 115, h: 24 },
      {
        id: "l3_lift",
        type: "moving",
        x: 770,
        y: 338,
        w: 100,
        h: 22,
        axis: "y",
        min: 215,
        max: 338,
        speed: 72,
        switchId: "l3_sw_blue"
      },
      {
        id: "l3_bridge_blue",
        type: "switchPlatform",
        x: 515,
        y: 300,
        w: 120,
        h: 20,
        switchId: "l3_sw_blue",
        activeWhen: true,
        color: "#06b6d4",
        label: "CYAN BRIDGE"
      },
      { id: "l3_upperright", type: "static", x: 710, y: 220, w: 110, h: 24 },
      { id: "l3_upperleft", type: "static", x: 145, y: 240, w: 130, h: 24 },
      {
        id: "l3_bridge_gold",
        type: "switchPlatform",
        x: 375,
        y: 175,
        w: 115,
        h: 20,
        switchId: "l3_sw_gold",
        activeWhen: true,
        color: "#f59e0b",
        label: "GOLD BRIDGE"
      },
      { id: "l3_exit", type: "static", x: 785, y: 140, w: 205, h: 30 },
      {
        id: "l3_gate",
        type: "switchPlatform",
        x: 785,
        y: 0,
        w: 22,
        h: 140,
        switchId: "l3_sw_gold",
        activeWhen: false,
        isGate: true,
        color: "#f59e0b",
        label: "LOCKED"
      }
    ],
    switches: [
      {
        id: "l3_sw_blue",
        x: 635,
        y: 402,
        w: 36,
        h: 18,
        color: "#06b6d4",
        label: "Lift & Bridge"
      },
      {
        id: "l3_sw_gold",
        x: 195,
        y: 222,
        w: 36,
        h: 18,
        color: "#f59e0b",
        label: "Gate & Bridge"
      }
    ],
    hazards: [
      {
        id: "l3_hz_1",
        x: 450,
        y: 408,
        r: 13,
        axis: "x",
        min: 405,
        max: 535,
        speed: 96
      },
      {
        id: "l3_hz_2",
        x: 685,
        y: 265,
        r: 13,
        axis: "y",
        min: 220,
        max: 310,
        speed: 78
      },
      {
        id: "l3_hz_3",
        x: 565,
        y: 150,
        r: 12,
        axis: "y",
        min: 112,
        max: 204,
        speed: 72
      }
    ],
    gems: [
      { x: 270, y: 396 },
      { x: 450, y: 338 },
      { x: 650, y: 370 },
      { x: 330, y: 198 },
      { x: 735, y: 178 },
      { x: 655, y: 112 }
    ],
    checkpoints: [
      { x: 244, y: 212, w: 22, h: 28, spawn: { x: 220, y: 202 } }
    ],
    ghostHints: [],
    signs: [
      { x: 105, y: 438, text: "Ride the moving platform to the circuit!" },
      { x: 650, y: 344, text: "Blue switch powers the lift." },
      { x: 215, y: 188, text: "Gold switch opens the final gate." }
    ]
  }
];
