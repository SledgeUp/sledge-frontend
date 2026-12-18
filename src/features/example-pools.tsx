// Fictional snapshots. No auth, storage or market requests from the playground.
export const examples = [
  [
    "Will Arsenal beat Liverpool?",
    "Football",
    "crowd",
    64,
    480,
    37,
    "2h 15m",
    "Arsenal at home? Easy call.",
    "Liverpool haven’t lost away yet.",
    "Premier League",
    "ARS v LIV",
  ],
  [
    "Will Man City keep a clean sheet?",
    "Football",
    "field",
    47,
    320,
    25,
    "4h 10m",
    "They’ve got their captain back.",
    "One counter is all it takes.",
    "Premier League",
    "MCI v CHE",
  ],
  [
    "Will the encore last over 15 minutes?",
    "Music",
    "gig",
    71,
    280,
    24,
    "48m",
    "Three extra songs, minimum.",
    "Venue has a strict curfew.",
    "The Green Room",
    "Festival night",
  ],
  [
    "Will the finals go to a fifth map?",
    "Gaming",
    "gaming",
    58,
    190,
    21,
    "1h 05m",
    "These two are evenly matched.",
    "I’m calling a clean sweep.",
    "Esports",
    "Grand final",
  ],
  [
    "Will Mumbai chase down 180?",
    "Cricket",
    "cricket",
    43,
    220,
    28,
    "24m",
    "Batting second is a gift here.",
    "Too much spin on this pitch.",
    "T20 cricket",
    "Mumbai v Delhi",
  ],
  [
    "Will the next console launch this year?",
    "Tech",
    "tech",
    38,
    140,
    16,
    "2d",
    "Dev kits are already out.",
    "The launch games need time.",
    "Hardware",
    "Console watch",
  ],
  [
    "Will both teams score at Anfield?",
    "Football",
    "field",
    72,
    355,
    33,
    "22h",
    "Both sides press high.",
    "I see a 1–0.",
    "Premier League",
    "LIV v TOT",
  ],
  [
    "Will the DJ play an unreleased track?",
    "Music",
    "mic",
    66,
    175,
    18,
    "5h",
    "He teased one yesterday.",
    "It’s a classics set.",
    "After Hours",
    "Closing set",
  ],
  [
    "Will the home team hit 15 threes?",
    "Basketball",
    "ball",
    56,
    318,
    31,
    "6h",
    "They average sixteen.",
    "Too much pressure tonight.",
    "Basketball",
    "Game seven",
  ],
] as const;
export const members = ["You", "Mira", "Jay", "Zoe", "Leo"];
export const legs = [0, 1, 6];
export type Picks = Record<number, boolean>;
export function Photo({
  name,
  square = false,
}: {
  name: string;
  square?: boolean;
}) {
  return (
    <img
      alt=""
      className={square ? "square" : "avatar"}
      width={square ? 47 : 30}
      height={square ? 47 : 30}
      src={`/pulse/${name}.jpg`}
    />
  );
}
export function Face({ index }: { index: number }) {
  return <Photo name={"bacdf"[index]!} />;
}
export function Faces({ count }: { count: number }) {
  return (
    <span className="faces">
      {members.slice(0, count).map((m, i) => (
        <Face key={m} index={i} />
      ))}
    </span>
  );
}
export function ExampleChart({ yes, id }: { yes: boolean; id: number }) {
  const data = [
    20, 24, 21, 18, 15, 16, 12, 11, 18, 22, 20, 24, 26, 24, 27, 26, 22, 17, 18,
    12, 13, 9, 12, 8, 6, 10, 7, 5, 6, 4, 7, 4, 7, 6, 9, 8, 7, 3,
  ];
  const points = data.map((y, i) => {
    const t = Math.round(
      y + Math.sin(i * 1.7 + id) * 2 + Math.sin(i * 0.4 + id * 2) * 3,
    );
    return yes ? t + 6 : 41 - t;
  });
  const d = "M" + points.map((y, i) => i * 8 + " " + y).join("L");
  const key = "spark" + id + yes;
  return (
    <svg
      aria-hidden="true"
      className="line"
      viewBox="0 0 300 50"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={key} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".28" />
          <stop stopColor="currentColor" offset="1" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill={`url(#${key})`} d={d + "V50H0Z"} />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
        d={d}
      />
      <circle cx="296" cy={points.at(-1)} r="3" fill="currentColor" />
    </svg>
  );
}
