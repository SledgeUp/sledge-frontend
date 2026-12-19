"use client";

import { useEffect, useState } from "react";
import { request } from "@vertigo/consumer-contracts";
import type { PilotFunnels, PilotJourney } from "../lib/matchday-competitions";

const rate = (metric: PilotJourney) =>
  metric.eligible
    ? Math.round((100 * metric.completed) / metric.eligible) + "%"
    : "—";
export function PilotFunnelPanel() {
  const [data, setData] = useState<PilotFunnels | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void request<PilotFunnels>("/care/operator/pilot-funnels", {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) {
          setData(value);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(true);
        }
      });
    return () => controller.abort();
  }, [refresh]);
  return (
    <section aria-label="Pilot journeys">
      <div className="spread">
        <h3>Pilot journeys</h3>
        <button
          className="button small"
          onClick={() => setRefresh((n) => n + 1)}
        >
          Refresh pilot journeys
        </button>
      </div>
      {error && (
        <p className="small muted" role="status">
          Pilot journeys couldn’t load. Refresh to try again.
        </p>
      )}
      {!data && !error && (
        <p className="small muted" role="status">
          Loading pilot journeys…
        </p>
      )}
      {data && !data.enabled && (
        <p className="small muted">
          Enable pilot analytics to measure these journeys.
        </p>
      )}
      {data?.enabled && (
        <>
          <div className="care-stat-grid">
            <div>
              <b>{rate(data.activation)}</b>
              <span>Invite to first prediction</span>
              <small>
                {data.activation.completed}/{data.activation.eligible} accepted
                group invites
              </small>
              {data.activation.medianMinutes !== null && (
                <small>
                  Median {data.activation.medianMinutes} min from acceptance
                </small>
              )}
            </div>
            <div>
              <b>{data.funding ? rate(data.funding) : "—"}</b>
              <span>Shared tickets fully funded</span>
              {data.funding ? (
                <>
                  <small>
                    {data.funding.completed}/{data.funding.eligible} verified
                    shared tickets
                  </small>
                  {!!data.funding.unavailable && (
                    <small>
                      {data.funding.unavailable} ticket records awaiting
                      verification
                    </small>
                  )}
                </>
              ) : (
                <small>Chain verification unavailable</small>
              )}
            </div>
            <div>
              {data.settlements && <p>{data.settlements.completed}/{data.settlements.eligible} payments confirmed · {data.settlements.medianSeconds==null?"No timed payments yet":data.settlements.medianSeconds+"s median from discovery to payment"}</p>}
              <b>{rate(data.returnGroups)}</b>
              <span>Groups back for a second matchday</span>
              <small>
                {data.returnGroups.completed}/{data.returnGroups.eligible}{" "}
                groups with a confirmed matchday stake {data.returningPeople!=null && " · "+data.returningPeople+" returning people"}
              </small>
            </div>
          </div>
          <p className="small muted">
            Counts use confirmed entries from opted-in pilot accounts. Return
            visits count when a group has confirmed pool stakes on two started
            matchdays.
          </p>
        </>
      )}
    </section>
  );
}
