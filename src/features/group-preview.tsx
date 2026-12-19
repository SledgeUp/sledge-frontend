"use client";

import { useState, type FormEvent } from "react";
import { Face, Faces } from "./example-pools";

const views = ["Matchdays", "Chat", "Custom pools", "Watch together"] as const;
type View = (typeof views)[number];
type Side = "Yes" | "No";
type Pool = { id: number; question: string; rule: string; pick?: Side };

const initialChat = [
  { author: "Mira", text: "I’ve got Arsenal. Who’s with me?", face: 1 },
  { author: "Jay", text: "I’m bookmarking this for full time.", face: 2 },
];
const initialPools: Pool[] = [
  {
    id: 0,
    question: "Will either team score before 30′?",
    rule: "Use the official Premier League match report. Entries close at kickoff.",
  },
];

export function GroupPreview() {
  const [view, setView] = useState<View>("Matchdays");
  const [group, setGroup] = useState({
    name: "The Sunday Club",
    open: false,
    example: true,
  });
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [going, setGoing] = useState(false);
  const [watching, setWatching] = useState(false);
  const [chat, setChat] = useState(initialChat);
  const [pools, setPools] = useState(initialPools);
  const [creatingPool, setCreatingPool] = useState(false);

  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    if (!name) return;
    setGroup({
      name,
      open: form.get("visibility") === "public",
      example: false,
    });
    setChat([]);
    setPools([]);
    setGoing(false);
    setWatching(false);
    setCreatingPool(false);
    setCreatingGroup(false);
    setView("Matchdays");
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = String(new FormData(form).get("message")).trim();
    if (!message) return;
    setChat((previous) => [
      ...previous,
      { author: "You", text: message, face: 0 },
    ]);
    form.reset();
  }

  function createPool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const question = String(form.get("question")).trim();
    const rule = String(form.get("rule")).trim();
    if (!question || !rule) return;
    setPools((previous) => [
      ...previous,
      { id: previous.length, question, rule },
    ]);
    setCreatingPool(false);
  }

  return (
    <section
      className="wrap group-preview"
      id="group-preview"
      aria-labelledby="group-preview-title"
    >
      <div className="group-preview-intro">
        <h2 id="group-preview-title">A home for your group.</h2>
        <p>
          Create a public or invite-only group. Plan matchdays, make your own
          pools, chat and watch live streams together.
        </p>
      </div>
      <div className="group-preview-shell">
        <aside className="group-preview-sidebar">
          <div className="group-preview-identity">
            <span aria-hidden="true" className="group-preview-mark">
              {group.name
                .split(/\s+/)
                .filter((word) => word.toLowerCase() !== "the")
                .slice(0, 2)
                .map((word) => word[0])
                .join("")
                .toUpperCase() || "G"}
            </span>
            <div>
              <strong>{group.name}</strong>
              <small>
                Created by {group.example ? "Mira" : "you"} ·{" "}
                {group.open ? "Public" : "Invite-only"}
              </small>
            </div>
          </div>
          {group.example && <Faces count={4} />}
          <nav
            aria-label="Example group sections"
            className="group-preview-nav"
          >
            {views.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={view === item && !creatingGroup}
                onClick={() => {
                  setCreatingGroup(false);
                  setView(item);
                }}
              >
                {item}
              </button>
            ))}
            <a href="#tickets">
              Shared slips <span aria-hidden="true">↘</span>
            </a>
          </nav>
          <button
            type="button"
            className="group-preview-new"
            aria-expanded={creatingGroup}
            onClick={() => setCreatingGroup((previous) => !previous)}
          >
            Create a group
          </button>
        </aside>

        <div className="group-preview-main">
          <div className="group-preview-top">
            <span>{creatingGroup ? "Create a group" : view}</span>
            <small>Interactive example</small>
          </div>
          {creatingGroup ? (
            <form
              className="group-preview-content group-preview-form"
              onSubmit={createGroup}
            >
              <h3>Start a group</h3>
              <label>
                Group name{" "}
                <input name="name" maxLength={40} required autoComplete="off" />
              </label>
              <label>
                Visibility{" "}
                <select name="visibility">
                  <option value="private">Invite-only</option>
                  <option value="public">Public</option>
                </select>
              </label>
              <button className="btn primary" type="submit">
                Create example group
              </button>
            </form>
          ) : view === "Matchdays" ? (
            <>
              <div className="group-preview-photo">
                <small>Premier League · Saturday, 17:30</small>
                <h3>Arsenal v Liverpool</h3>
                <span>
                  {pools.length} {pools.length === 1 ? "pool" : "pools"} ·{" "}
                  {Number(going) + (group.example ? 6 : 0)} going
                </span>
              </div>
              <div className="group-preview-content group-preview-match">
                <div>
                  <h3>Make a matchday of it</h3>
                  <p>
                    RSVP, open a pool before kickoff and stay with your group
                    through the final whistle.
                  </p>
                </div>
                <button
                  className="btn primary"
                  type="button"
                  aria-pressed={going}
                  onClick={() => setGoing((previous) => !previous)}
                >
                  {going ? "✓ Going" : "I’m going"}
                </button>
              </div>
              <div className="group-preview-actions">
                <button type="button" onClick={() => setView("Chat")}>
                  Open group chat <span aria-hidden="true">↗</span>
                </button>
                <button type="button" onClick={() => setView("Custom pools")}>
                  Open custom pools <span aria-hidden="true">↗</span>
                </button>
                <button type="button" onClick={() => setView("Watch together")}>
                  Watch together <span aria-hidden="true">↗</span>
                </button>
              </div>
            </>
          ) : view === "Chat" ? (
            <div className="group-preview-content">
              <h3>Group chat</h3>
              <ul
                className="group-preview-chat"
                aria-label="Example messages"
                aria-live="polite"
              >
                {chat.map(({ author, text, face }, index) => (
                  <li key={index}>
                    <Face index={face} />
                    <div>
                      <b>{author}</b>
                      <p>{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {!chat.length && <p>Send the first message to your group.</p>}
              <form className="group-preview-compose" onSubmit={sendMessage}>
                <input
                  name="message"
                  aria-label="Message your group"
                  placeholder="Message your group"
                  maxLength={240}
                  required
                  autoComplete="off"
                />
                <button className="btn primary" type="submit">
                  Send
                </button>
              </form>
            </div>
          ) : view === "Custom pools" ? (
            <div className="group-preview-content">
              <div className="group-preview-match">
                <div>
                  <h3>Custom pools</h3>
                  <p>Write the question and set the rules.</p>
                </div>
                <button
                  type="button"
                  className="btn primary"
                  aria-expanded={creatingPool}
                  onClick={() => setCreatingPool((previous) => !previous)}
                >
                  {creatingPool ? "Cancel" : "New pool"}
                </button>
              </div>
              {creatingPool && (
                <form className="group-preview-form" onSubmit={createPool}>
                  <label>
                    Question <input name="question" maxLength={110} required />
                  </label>
                  <label>
                    Resolution rule{" "}
                    <textarea name="rule" maxLength={220} rows={2} required />
                  </label>
                  <button type="submit" className="btn primary">
                    Publish example pool
                  </button>
                </form>
              )}
              <div className="group-preview-pools">
                {pools.map((pool) => (
                  <article key={pool.id} className="group-preview-pool">
                    <h4>{pool.question}</h4>
                    <p>{pool.rule}</p>
                    <div
                      className="group-preview-sides"
                      role="group"
                      aria-label={pool.question}
                    >
                      {(["Yes", "No"] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          aria-pressed={pool.pick === side}
                          onClick={() =>
                            setPools((previous) =>
                              previous.map((item) =>
                                item.id === pool.id
                                  ? { ...item, pick: side }
                                  : item,
                              ),
                            )
                          }
                        >
                          {side}
                        </button>
                      ))}
                    </div>
                    {pool.pick && (
                      <small role="status">
                        Example pick saved · {pool.pick}
                      </small>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="group-preview-photo">
                <small>Live stream preview</small>
                <h3>Mira’s watch-along</h3>
                <span>Arsenal v Liverpool</span>
              </div>
              <div className="group-preview-content group-preview-match">
                <div>
                  <h3>Watch with your people</h3>
                  <p>
                    Hosts can start a live stream for the group. Catch the
                    action with group chat alongside it.
                  </p>
                  {watching && (
                    <small role="status">
                      You joined the example watch-along.
                    </small>
                  )}
                </div>
                <button
                  className="btn primary"
                  type="button"
                  onClick={() => setWatching((previous) => !previous)}
                >
                  {watching ? "Leave preview" : "Join watch preview"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
