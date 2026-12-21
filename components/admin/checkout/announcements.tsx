"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";

type Result = { message: string; ok: boolean };
const Announce = createContext<(message: string) => void>(() => {});
const initial = { message: "", ok: false };

/** Keeps the result of the last saved action on screen: the row and its panel leave the list once they are solved. */
export function CheckoutAnnouncements({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  return <Announce value={setMessage}>
    {message ? <p role="status" className="sticky top-2 z-10 mt-5 rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success">{message}</p> : null}
    {children}
  </Announce>;
}

export function useCheckoutAction<State extends Result>(action: (previous: State, form: FormData) => Promise<State>) {
  const announce = useContext(Announce);
  return useActionState<State, FormData>(async (previous, form) => {
    const result = await action(previous as State, form);
    announce(result.ok ? result.message : "");
    return result;
  }, initial as Awaited<State>);
}
