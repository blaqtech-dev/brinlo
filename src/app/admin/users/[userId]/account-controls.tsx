
"use client";

import { useActionState } from "react";
import {
  suspendStudent,
  reactivateStudent,
  type AccountActionState,
} from "./actions";

const initialState: AccountActionState = {
  success: undefined,
  error: undefined,
};
export default function AccountControls({
  userId,
  isSuspended,
}: {
  userId: string;
  isSuspended: boolean;
}) {
  const [suspendState, suspendAction, suspendPending] = useActionState(
    suspendStudent,
    initialState
  );

  const [reactivateState, reactivateAction, reactivatePending] = useActionState(
    reactivateStudent,
    initialState
  );

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      <h3 className="font-semibold text-gray-900">Account Management</h3>
      <p className="mt-1 text-sm text-gray-500">
        Control this student's access to BRINLO.
      </p>

      {isSuspended ? (
        <form action={reactivateAction} className="mt-5">
          <input type="hidden" name="userId" value={userId} />

          <button
            type="submit"
            disabled={reactivatePending}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {reactivatePending ? "Reactivating..." : "Reactivate Account"}
          </button>

          {reactivateState.error && (
            <p className="mt-3 text-sm text-red-600">
              {reactivateState.error}
            </p>
          )}

          {reactivateState.success && (
            <p className="mt-3 text-sm text-emerald-600">
              {reactivateState.success}
            </p>
          )}
        </form>
      ) : (
        <form action={suspendAction} className="mt-5">
          <input type="hidden" name="userId" value={userId} />

          <label
            htmlFor="suspension-reason"
            className="mb-2 block text-sm font-medium text-gray-700"
          >
            Reason for suspension
          </label>

          <textarea
            id="suspension-reason"
            name="reason"
            required
            maxLength={1000}
            rows={3}
            placeholder="Explain why this account needs to be suspended..."
            className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm outline-none focus:border-[#302B85] focus:bg-white"
          />

          <button
            type="submit"
            disabled={suspendPending}
            className="mt-4 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {suspendPending ? "Suspending..." : "Suspend Account"}
          </button>

          {suspendState.error && (
            <p className="mt-3 text-sm text-red-600">
              {suspendState.error}
            </p>
          )}

          {suspendState.success && (
            <p className="mt-3 text-sm text-emerald-600">
              {suspendState.success}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
