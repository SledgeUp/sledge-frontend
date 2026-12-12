"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConsumerError, request } from "@vertigo/consumer-contracts";
import type { Matchday } from "../lib/matchday";
import type {
  MatchdayParticipation,
  ReminderLead,
  Rsvp,
} from "../lib/matchday-participation";
import { matchdayCalendar } from "../lib/matchday-calendar";
import { Select } from "./select";
import { InterfaceIcon } from "./interface-icon";

export function useMatchdayParticipation(
  groupId: string,
  roomId?: string,
  version?: number,
) {
  const path = roomId
    ? "/groups/" + groupId + "/matchdays/" + roomId + "/participation"
    : null;
  const [data, setData] = useState<MatchdayParticipation | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const changing = useRef(false);
  const mounted = useRef(false);
  const refresh = useCallback(async () => {
    if (!path || changing.current) return;
    const current = ++generation.current;
    try {
      const result = await request<MatchdayParticipation>(path);
      if (!result || !Array.isArray(result.attendees))
        throw new Error("Matchday participation is unavailable.");
      if (current === generation.current) {
        setData(result);
        setError("");
      }
    } catch (e) {
      if (current !== generation.current) return;
      if (
        e instanceof ConsumerError &&
        ["NOT_FOUND", "FORBIDDEN", "AUTH_REQUIRED"].includes(e.code)
      )
        setData(null);
      setError("Couldn’t load matchday participation.");
    }
  }, [path]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    if (!path) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30_000);
    return () => {
      mounted.current = false;
      generation.current++;
      window.clearInterval(timer);
    };
  }, [path, version, refresh]);
  const update = async (
    change: { rsvp: Rsvp | null } | { leadMinutes: ReminderLead | null },
    poolId?: string,
  ) => {
    if (!path || changing.current) return;
    changing.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    try {
      const result = await request<MatchdayParticipation>(
        path + (poolId ? "/pools/" + poolId : ""),
        { method: "PATCH", body: JSON.stringify(change) },
      );
      if (mounted.current) setData(result);
    } catch (e) {
      if (!mounted.current) return;
      if (
        e instanceof ConsumerError &&
        ["NOT_FOUND", "FORBIDDEN", "AUTH_REQUIRED"].includes(e.code)
      )
        setData(null);
      setError(
        e instanceof Error ? e.message : "Couldn’t save your selection.",
      );
    } finally {
      changing.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { data, error, busy, refresh, update };
}

const leadOptions = [
  { value: "off", label: "Off" },
  { value: 15, label: "15 min before" },
  { value: 30, label: "30 min before" },
  { value: 60, label: "1 hour before" },
] as const;
export function ReminderSelect({
  value,
  onChange,
  disabled,
  label,
  title,
  onlyOff = false,
}: {
  value: ReminderLead | null;
  onChange: (lead: ReminderLead | null) => void;
  disabled: boolean;
  label: string;
  title: string;
  onlyOff?: boolean;
}) {
  return (
    <div className="md-reminder-control">
      <span>{title}</span>
      <Select
        ariaLabel={label}
        value={value ?? "off"}
        onChange={(value) => onChange(value === "off" ? null : value)}
        options={
          onlyOff
            ? leadOptions.filter(
                (option) => option.value === "off" || option.value === value,
              )
            : [...leadOptions]
        }
        disabled={disabled}
      />
    </div>
  );
}
export function MatchdayParticipationPanel({
  day,
  groupId,
  viewer,
  now,
  state,
}: {
  day: Matchday;
  groupId: string;
  viewer: string;
  now: number;
  state: ReturnType<typeof useMatchdayParticipation>;
}) {
  const { data, busy, error, update, refresh } = state;
  const [calendarNotice, setCalendarNotice] = useState<{
    version: number;
    text: string;
  } | null>(null);
  const future = Date.parse(day.startsAt) > now;
  const saveCalendar = () => {
    try {
      const url = new URL(
        "/app#/g/" + groupId + "/matchdays/" + day.roomId,
        location.origin,
      ).href;
      const blob = new Blob([matchdayCalendar(day, url)], {
        type: "text/calendar;charset=utf-8",
      });
      const link = document.createElement("a");
      const objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      link.download = "sledge-matchday.ics";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setCalendarNotice({
        version: day.version,
        text: "Calendar file downloaded.",
      });
    } catch {
      setCalendarNotice({
        version: day.version,
        text: "Couldn’t download the calendar file. Try again.",
      });
    }
  };
  const going =
    data?.attendees.filter((person) => person.rsvp === "going") ?? [];
  const maybe =
    data?.attendees.filter((person) => person.rsvp === "maybe") ?? [];
  return (
    <section
      className="md-participation"
      aria-label="Matchday RSVP and reminders"
    >
      <div className="md-rsvp">
        <h3>{future ? "Are you joining?" : "Who joined the plan"}</h3>
        {data && (
          <>
            {(future || data.rsvp) && (
              <div className="actions" role="group" aria-label="Your RSVP">
                {(["going", "maybe"] as const).map((value) => (
                  <button
                    className={
                      "button" + (data.rsvp === value ? " primary" : "")
                    }
                    aria-pressed={data.rsvp === value}
                    disabled={busy || (!future && data.rsvp !== value)}
                    key={value}
                    onClick={() =>
                      void update({ rsvp: data.rsvp === value ? null : value })
                    }
                  >
                    {value === "going" ? "Going" : "Maybe"}
                  </button>
                ))}
              </div>
            )}
            <details className="md-attendees">
              <summary>
                {going.length} going · {maybe.length} maybe
              </summary>
              {going.length === 0 && maybe.length === 0 && (
                <p className="small muted">No responses yet.</p>
              )}
              {(
                [
                  ["Going", going],
                  ["Maybe", maybe],
                ] as const
              ).map(
                ([label, people]) =>
                  people.length > 0 && (
                    <div key={label}>
                      <b>{label}</b>
                      <ul>
                        {people.map((person) => (
                          <li key={person.userId}>
                            {person.userId === viewer
                              ? "You"
                              : person.displayName}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ),
              )}
            </details>
          </>
        )}
        {!data && !error && (
          <p className="muted small" role="status">
            Loading responses…
          </p>
        )}
      </div>
      <div className="md-reminder">
        <h3>Keep the time</h3>
        {data && (future || data.leadMinutes !== null) && (
          <ReminderSelect
            label="Matchday reminder"
            title="In-app reminder"
            value={data.leadMinutes}
            disabled={busy}
            onlyOff={!future}
            onChange={(leadMinutes) => void update({ leadMinutes })}
          />
        )}
        {data && !data.remindersEnabled && (
          <p className="small muted">
            Enable Matchday and closing reminders in{" "}
            <a href="/app#/account">Account settings</a> to receive alerts.
          </p>
        )}
        <button className="button" onClick={saveCalendar}>
          <InterfaceIcon name="clock" /> Add to calendar
        </button>
        <p className="small muted">
          Import the calendar file in your calendar app. If the host moves the
          matchday, export the updated file here.
        </p>
        {calendarNotice && (
          <p className="small" role="status">
            {calendarNotice.version === day.version
              ? calendarNotice.text
              : "This matchday changed. Export the latest calendar file."}
          </p>
        )}
      </div>
      {error && (
        <div className="feed-feedback" role="status">
          <span>{error}</span>
          <button
            className="button small"
            disabled={busy}
            onClick={() => void refresh()}
          >
            Refresh RSVP and reminders
          </button>
        </div>
      )}
    </section>
  );
}
