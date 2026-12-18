"use client";
import { useState, useRef, type CSSProperties } from "react";
import {
  examples as pools,
  Face,
  Faces,
  Photo,
  members,
  legs,
  ExampleChart,
  type Picks,
} from "./example-pools";
import { InterfaceIcon as Icon } from "./interface-icon";
import { ThemeToggle } from "./theme-toggle";
import { TicketExample } from "./ticket-example";
import { SledgeLogo } from "./rally-logo";

const tabs = ["Explore", "Groups", "My picks", "Saved"] as const;
const sorts = ["Trending", "Closing soon", "Biggest pools", "Saved"] as const;
const sides = [true, false];
const ids = pools.map((_, i) => i);
const bg = (i: number) =>
  ({ "--bg": `url(/pulse/${pools[i]![2]}.jpg)` }) as CSSProperties;
const initialPicks = { 0: true, 1: false };

export function Playground() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Explore");
  const [cat, setCat] = useState("All"),
    [query, search] = useState("");
  const [sort, order] = useState<(typeof sorts)[number]>("Trending");
  const [saved, save] = useState([0, 2, 3]);
  const [index, feature] = useState(0),
    [take, advance] = useState(0);
  const [picks, setPicks] = useState<Picks>(initialPicks),
    [owners, resize] = useState(3);
  const [id, select] = useState(0),
    [yes, choose] = useState(true),
    [stake, amount] = useState(5),
    [receipt, confirm] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = pools[id]!,
    m = pools[index]!,
    comment = pools[[0, 3, 2][take]!]!;
  const count = Object.keys(picks).length;
  function pick(i: number, value: boolean) {
    setPicks((prev) => ({ ...prev, [i]: value }));
  }
  function open(i: number, side = picks[i] ?? true) {
    select(i);
    choose(side);
    confirm(false);
    dialog.current?.showModal();
  }
  function change(t: (typeof tabs)[number], c = "All") {
    search("");
    setTab(t);
    order(t === "Saved" ? "Saved" : "Trending");
    setCat(c);
  }
  const mark = (i: number) => (
    <button
      className={"tool" + (saved.includes(i) ? " marked" : "")}
      aria-label={"Save " + pools[i]![0]}
      aria-pressed={saved.includes(i)}
      onClick={() =>
        save(saved.includes(i) ? saved.filter((j) => j !== i) : [...saved, i])
      }
    >
      <Icon name="bookmark" />
    </button>
  );
  function tile(i: number) {
    const q = pools[i]!;
    return (
      <article key={i} className="panel market">
        <div className="flex top">
          <Photo name={q[2]} square />
          <button onClick={() => open(i)}>
            <b>{q[0]}</b>
            <span className="meta">
              {q[5]} players · {q[4]} test USDC · {q[6]}
            </span>
          </button>
          {mark(i)}
        </div>
        {sides.map((y) => {
          const pct = y ? q[3] : 100 - q[3];
          return (
            <button
              key={+y}
              onClick={() => open(i, y)}
              className={"odd " + (y ? "yes" : "no")}
            >
              <b>{y ? "Yes" : "No"}</b>
              <span className="track">
                <i style={{ width: pct + "%" }} />
              </span>
              <strong>{pct}%</strong>
            </button>
          );
        })}
      </article>
    );
  }
  const showBoard = !query.trim() && cat === "All" && tab === "Explore";
  const workspace = !query.trim() && (tab === "Groups" || tab === "My picks");
  const matches = (
    sort === "Closing soon" ? [4, 2, 3, 0, 1, 7, 8, 6, 5] : ids
  ).filter(
    (i) =>
      (cat === "All" || pools[i]![1] === cat) &&
      (sort !== "Saved" || saved.includes(i)) &&
      pools[i]!.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (sort === "Biggest pools")
    matches.sort((a, b) => pools[b]![4] - pools[a]![4]);
  return (
    <>
      <section
        className="wrap window"
        id="pools"
        aria-label="Interactive app example"
      >
        <div className="shell">
          <div className="frame flex">
            <i />
            <i />
            <i />
            <span>sledge.live</span>
            <a aria-label="Open Sledge" href="/app" className="tool">
              ↗
            </a>
          </div>
          <div className="desk">
            <div className="dtop flex">
              <SledgeLogo />
              <nav className="navs flex" aria-label="Preview">
                {tabs.map((t, i) => (
                  <button
                    key={t}
                    className={tab === t ? "active" : ""}
                    aria-pressed={tab === t}
                    onClick={() => change(t)}
                  >
                    <Icon
                      name={
                        (["explore", "groups", "picks", "bookmark"] as const)[
                          i
                        ]!
                      }
                    />
                    {t}
                  </button>
                ))}
              </nav>
              <div className="flex end">
                <label>
                  <Icon name="search" />
                  <input
                    type="search"
                    placeholder="Search"
                    aria-label="Search example pools"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <ThemeToggle />
                <button
                  aria-label="Open shared picks"
                  onClick={() => change("My picks")}
                  className="cart"
                >
                  <Icon name="picks" />
                  {count}
                </button>
                <Face index={0} />
              </div>
            </div>
            <div className="work">
              <div className="cats flex">
                <small>Example data</small>
                {[
                  "All",
                  "Football",
                  "Cricket",
                  "Music",
                  "Gaming",
                  "Tech",
                  "Basketball",
                ].map((c) => (
                  <button
                    key={c}
                    className={cat === c && tab === "Explore" ? "active" : ""}
                    onClick={() => change("Explore", c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {showBoard && (
                <>
                  <div className="showcase">
                    <section className="spot panel" style={bg(index)}>
                      <div className="flex between">
                        <strong className="kicker">
                          <Icon name="explore" />
                          {m[9]}
                        </strong>
                        <div className="flex">
                          {mark(index)}
                          {[-1, 1].map((dir) => (
                            <button
                              key={dir}
                              aria-label={
                                (dir === 1 ? "Next" : "Previous") + " example"
                              }
                              onClick={() =>
                                feature(
                                  (index + dir + pools.length) % pools.length,
                                )
                              }
                              className="tool"
                            >
                              <span
                                style={{
                                  transform: dir === 1 ? "" : "rotate(180deg)",
                                }}
                              >
                                <Icon name="chevron" />
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <h2>{m[0]}</h2>
                      <span className="meta">
                        {m[5]} players · {m[4]} test USDC · {m[6]} left
                      </span>
                      <div className="sides">
                        {sides.map((y) => (
                          <button
                            key={+y}
                            onClick={() => open(index, y)}
                            className={y ? "yes" : "no"}
                          >
                            <span className="between flex">
                              <b>{y ? "Yes" : "No"}</b>↗
                            </span>
                            <span className="pct">
                              {y ? m[3] : 100 - m[3]}
                              <small>%</small>
                            </span>
                            <ExampleChart yes={y} id={index} />
                            <span className="quote">{m[y ? 7 : 8]}</span>
                            <span className="by">
                              <Face index={y ? 1 : 2} />
                              {y ? "Mira" : "Jay"}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                    <div className="social">
                      <section className="panel takes">
                        <div className="between flex">
                          <b className="kicker">
                            <Icon name="activity" /> Group takes
                          </b>
                          <button
                            className="tool"
                            onClick={() => advance((take + 1) % 3)}
                            aria-label="Next take"
                          >
                            <Icon name="chevron" />
                          </button>
                        </div>
                        <button onClick={() => open([0, 3, 2][take]!, true)}>
                          <q>{comment[7]}</q>
                          <span className="by">
                            <Face index={take + 1} />
                            {members[take + 1]} · Yes on {comment[10]}
                          </span>
                        </button>
                      </section>
                      <section className="panel leaders">
                        <b className="kicker">
                          <Icon name="standings" />
                          Biggest pools
                        </b>
                        {[0, 6, 1].map((j, k) => (
                          <button key={j} onClick={() => open(j)}>
                            <small>0{k + 1}</small>
                            <span>{pools[j]![10]}</span>
                            <b>
                              {pools[j]![4]} <small>test USDC</small>
                            </b>
                          </button>
                        ))}
                      </section>
                    </div>
                  </div>
                  <h3>
                    In play <Icon name="chevron" />
                  </h3>
                  <div className="stories">
                    {[0, 3, 2].map((i) => (
                      <button
                        key={i}
                        className="story"
                        style={bg(i)}
                        onClick={() => open(i)}
                      >
                        <span className="tag">
                          <i />
                          {pools[i]![9]}
                        </span>
                        <strong>{pools[i]![10]}</strong>
                        <span>
                          {pools[i]![6]} left · {pools[i]![5]} playing
                        </span>
                        <Faces count={3} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              {workspace ? (
                <div className="club">
                  <div>
                    <h2>{tab === "Groups" ? "The Sunday Club" : "My picks"}</h2>
                    {legs
                      .filter((i) => tab === "Groups" || i in picks)
                      .map((j, i) => (
                        <div className="msg" key={j}>
                          <span className="by">
                            <Face index={i % owners} />
                            {members[i % owners]} ·{" "}
                            {j in picks
                              ? picks[j]
                                ? "Yes"
                                : "No"
                              : "Open question"}
                          </span>
                          <p>
                            {
                              [
                                "Who’s backing Arsenal with me?",
                                "City clean sheet? I’m taking No.",
                                "One last pick for the parlay?",
                              ][i]
                            }
                          </p>
                          {tile(j)}
                        </div>
                      ))}
                  </div>
                  <section className="builder panel">
                    <div className="flex between">
                      <b>Shared parlay</b>
                      <Faces count={owners} />
                    </div>
                    <h2>Sunday Club</h2>
                    <p>
                      Build one prediction together. Pick a side for each match.
                    </p>
                    {legs.map((j, i) => (
                      <div className="leg" key={j}>
                        <span className="by">
                          <Face index={i % owners} />
                          {members[i % owners]} · {pools[j]![10]}
                        </span>
                        <b>{pools[j]![0]}</b>
                        <div className="flex">
                          {sides.map((y) => (
                            <button
                              key={+y}
                              aria-pressed={picks[j] === y}
                              className={
                                (y ? "yes" : "no") +
                                (picks[j] === y ? " chosen" : "")
                              }
                              onClick={() => pick(j, y)}
                            >
                              {y ? "Yes" : "No"}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <p>{count} picks · All must hit</p>
                    <a className="btn primary wide" href="#tickets">
                      Split the ticket →
                    </a>
                  </section>
                </div>
              ) : (
                <>
                  <div className="between flex listing">
                    <h3>
                      {sort === "Saved"
                        ? "Saved"
                        : cat === "All"
                          ? "All pools"
                          : cat}
                    </h3>
                    <div className="flex sorts">
                      {sorts.map((s) => (
                        <button
                          key={s}
                          aria-pressed={sort === s}
                          onClick={() => {
                            if (s === "Saved" || tab === "Saved")
                              change(s === "Saved" ? "Saved" : "Explore");
                            order(s);
                          }}
                          className={sort === s ? "active" : ""}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="markets">
                    {matches.length ? (
                      (showBoard && sort === "Trending"
                        ? matches.slice(0, 3)
                        : matches
                      ).map(tile)
                    ) : (
                      <p>
                        {sort === "Saved" && !query
                          ? "Bookmark a pool to save it here."
                          : "No matching pools."}{" "}
                        <button
                          className="link"
                          onClick={() => change("Explore")}
                        >
                          Show all pools
                        </button>
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
      <TicketExample
        picks={picks}
        owners={owners}
        resize={resize}
        pick={pick}
        reset={() => {
          setPicks(initialPicks);
          resize(3);
        }}
      />
      <dialog ref={dialog} aria-label="Example pool">
        <div className="flex between">
          <b>{selected[9]} · Example</b>
          <button
            className="tool"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            ✕
          </button>
        </div>
        <h2>{selected[0]}</h2>
        {receipt ? (
          <>
            <h3>
              {stake} test USDC on {yes ? "Yes" : "No"}
            </h3>
            <p>
              If your side wins, you share the pot with everyone who backed it.
              No transaction was sent.
            </p>
            <button
              className="btn primary wide"
              onClick={() => dialog.current?.close()}
            >
              Done
            </button>
          </>
        ) : (
          <>
            <div className="flex choice">
              {sides.map((y) => (
                <button
                  key={+y}
                  onClick={() => choose(y)}
                  className={(y ? "yes" : "no") + (yes === y ? " chosen" : "")}
                >
                  {y ? "Yes" : "No"} · {y ? selected[3] : 100 - selected[3]}%
                </button>
              ))}
            </div>
            <b>Stake · test USDC</b>
            <div className="flex chips">
              {[1, 5, 10, 25].map((x) => (
                <button
                  key={x}
                  className={stake === x ? "active" : ""}
                  onClick={() => amount(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            <p>Example only. No funds move.</p>
            <button className="btn primary wide" onClick={() => confirm(true)}>
              Preview {stake} on {yes ? "Yes" : "No"} →
            </button>
            {legs.includes(id) && (
              <button
                className="link wide"
                onClick={() => {
                  pick(id, yes);
                  dialog.current?.close();
                  change("My picks");
                  document.getElementById("pools")?.scrollIntoView();
                }}
              >
                Use this pick in Sunday Club
              </button>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
