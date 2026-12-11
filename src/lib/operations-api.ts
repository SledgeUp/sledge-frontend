"use client";

import type {
  ApiErrorBody,
  ApiErrorReason,
  SettlementReference,
} from "@vertigo/consumer-contracts";
import { browserAuth } from "./auth-browser";
import { API_URL } from "./backend";

export class OperationsError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
  get reason(): ApiErrorReason | undefined {
    return this.body.reason;
  }
}

/** Preserve typed error details from the shared operations contract. */
export async function operationsRequest<T>(
  path: string,
  input?: unknown,
): Promise<T> {
  const { data } = await browserAuth().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to continue.");
  const response = await fetch(API_URL + "/api/v1" + path, {
    method: input === undefined ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: input === undefined ? undefined : JSON.stringify(input),
    cache: "no-store",
  });
  const envelope = await response.json().catch(() => null);
  if (!envelope || envelope.ok !== true || !response.ok) {
    throw new OperationsError(
      response.status,
      envelope?.error ?? {
        code: "UNAVAILABLE",
        message:
          response.status === 404
            ? "This service is not available yet."
            : "The service could not be reached.",
      },
    );
  }
  return envelope.data as T;
}

export function minorAmount(
  amount: string,
  collateral: SettlementReference["collateral"],
) {
  if (
    !/^\d+$/.test(amount) ||
    !Number.isInteger(collateral.decimals) ||
    collateral.decimals < 0 ||
    collateral.decimals > 30
  )
    return "—";
  const digits = amount.padStart(collateral.decimals + 1, "0");
  const whole = collateral.decimals
    ? digits.slice(0, -collateral.decimals)
    : digits;
  const fraction = collateral.decimals
    ? digits.slice(-collateral.decimals).replace(/0+$/, "")
    : "";
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction ? "." + fraction : ""} ${collateral.symbol}`;
}

export const operationsDate = (value: string | null) =>
  value ? new Date(value).toLocaleString() : "—";
