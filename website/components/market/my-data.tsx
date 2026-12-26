"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import { ApiError } from "@/lib/market/api";
import { type DataCopyProgress, makeDataCopy, saveFile } from "@/lib/market/data-copy";
import { isolate } from "@/lib/market/t";
import { legal } from "@/lib/site";

import { useMarket } from "./context";
import { CARD, Message, PRIMARY } from "./parts";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const onHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

type State = { step: "start" } | { step: "making"; progress: DataCopyProgress | null } | { step: "done"; file: string; missing: number } | { step: "closed" };

/**
 * The private link from the "copy of your data" email. Its key is after "#" in the address, which
 * browsers never send to a server. One button: the file is made here, in the visitor's browser.
 */
export function MyDataPage() {
  const { web, href, notify } = useMarket();
  // The server doesn't see the key: until the page is running, it shows the start.
  const token = useSyncExternalStore(
    onHash,
    () => window.location.hash.slice(1),
    () => null,
  );
  const [state, setState] = useState<State>({ step: "start" });

  const download = async () => {
    if (!token) return;
    setState({ step: "making", progress: null });
    try {
      const { name, blob, missing } = await makeDataCopy(token, web("dataReadme", { email: legal.privacyEmail }), (progress) => setState({ step: "making", progress }));
      saveFile(name, blob);
      setState({ step: "done", file: name, missing });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return setState({ step: "closed" });
      setState({ step: "start" });
      notify({ id: "my-data", tone: "bad", title: web("failed"), body: err instanceof ApiError ? undefined : web("offline") });
    }
  };

  if (state.step === "closed" || (token !== null && !TOKEN.test(token)))
    return (
      <Message title={web("dataClosed")} body={web("dataClosedBody")}>
        <Link href={href("/market")} className={PRIMARY}>
          {web("home")}
        </Link>
      </Message>
    );

  const making = state.step === "making";
  const progress = making ? state.progress : null;
  const share = progress && progress.total > 0 ? progress.done / progress.total : 0;
  return (
    <section className={`${CARD} mx-auto max-w-[560px] p-6`}>
      <h1 className="text-[22px] leading-snug font-semibold text-heading">{web(state.step === "done" ? "dataDone" : "dataTitle")}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-foreground">{state.step === "done" ? web("dataDoneBody", { file: isolate(state.file) }) : web("dataBody")}</p>
      {state.step === "done" && state.missing > 0 && <p className="mt-2 text-[14px] leading-relaxed text-foreground">{web("dataMissing", { count: state.missing })}</p>}
      <p className="mt-3 text-[14px] leading-relaxed text-foreground-muted">{web("dataPrivate")}</p>
      <div className="mt-6">
        {making ? (
          <div role="status" className="flex min-h-12 flex-col justify-center gap-2.5">
            <p className="text-[14.5px] font-medium text-heading">{progress && progress.total > 0 ? web("dataPhotos", progress) : web("dataReading")}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
              <div className="h-full rounded-full bg-mark transition-[width] duration-300" style={{ width: `${Math.max(4, share * 100)}%` }} />
            </div>
            <p className="text-[13px] text-foreground-muted">{web("dataStay")}</p>
          </div>
        ) : (
          <button type="button" onClick={() => void download()} className={`${PRIMARY} w-full`}>
            {web(state.step === "done" ? "dataAgain" : "dataGet")}
          </button>
        )}
      </div>
    </section>
  );
}
