"use client";

import { useAuth } from "@clerk/nextjs";
import { startingArea } from "@neem/shared/marketplace/area";
import { useEffect, useState } from "react";

import { CookieLine } from "@/components/cookie-line";
import { CloseIcon, MapPinIcon } from "@/components/icons";
import { ASKED_COOKIE, keepAsked, readCookie } from "@/lib/market/city-cookie";
import { type Located, locateCity } from "@/lib/market/locate";

import { useMarket } from "./context";
import { Dialog } from "./dialog";
import { PAGE, PRIMARY, SECONDARY } from "./parts";

/** Why "Use my location" couldn't tell the city, in words. */
export function useLocationMessage() {
  const { t, web } = useMarket();
  return ({ status }: Located) => (status === "denied" ? web("locationDenied") : t(status === "unmatched" ? "explore.locationUnmatched" : "explore.locationFailed"));
}

/** Finding the city, and what to say about it, for the band and the pop-up. */
function useQuestion(onFound?: () => void) {
  const { t, cities, nameOf, setArea } = useMarket();
  const message = useLocationMessage();
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<Located | null>(null);
  const found = located?.status === "found" ? located.cityId : null;
  const locate = async () => {
    setLocating(true);
    const result = await locateCity(cities);
    setLocating(false);
    setLocated(result);
    if (result.status !== "found") return;
    onFound?.();
    setArea(startingArea(result.cityId, cities));
  };
  const city = nameOf(found);
  return {
    locating,
    locate: () => void locate(),
    found,
    title: found ? t("city.foundTitle", { city }) : t("city.askTitle"),
    body: found ? t(startingArea(found, cities).shown ? "city.foundBody" : "city.foundNone", { city }) : located ? message(located) : t("city.askBody"),
  };
}

/**
 * The first question (PLAN.md 7.17): where the person is, so the shop opens on what is delivered
 * there. A guest gets a band under the header, which covers nothing and says what cookies are for; the first sign-in without a city
 * asks once more, in a pop-up. Choosing by hand is always beside it.
 */
export function YourCity() {
  const { isSignedIn } = useAuth();
  const { cityQuestion } = useMarket();
  const [closed, setClosed] = useState(cityQuestion.closed);
  // Kept while its answer shows, though the city is then known.
  const [answered, setAnswered] = useState(false);
  const [popUp, setPopUp] = useState(false);
  const { unknownToAccount, picked } = cityQuestion;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (unknownToAccount && !picked && readCookie(ASKED_COOKIE) !== "account") setPopUp(true);
  }, [unknownToAccount, picked]);
  const close = () => {
    keepAsked(isSignedIn ? "account" : "guest");
    setClosed(true);
    setAnswered(false);
    setPopUp(false);
  };
  if (popUp) return <PopUp onClose={close} />;
  if (isSignedIn ? !answered : closed || (picked && !answered)) return null;
  return <Band onAnswer={() => setAnswered(true)} onClose={close} />;
}

function Band({ onAnswer, onClose }: { onAnswer: () => void; onClose: () => void }) {
  const { t, web, chooseCities } = useMarket();
  const { locating, locate, found, title, body } = useQuestion(onAnswer);
  return (
    <section aria-label={t("city.askTitle")} className="border-b border-line bg-highlight">
      <div className={`${PAGE} relative flex flex-col gap-3 py-3.5 md:flex-row md:items-center md:gap-5`}>
        <div className="flex min-w-0 flex-1 items-start gap-3 pe-10 md:items-center md:pe-0">
          <MapPinIcon size={22} className="mt-0.5 shrink-0 text-mark md:mt-0" />
          <div aria-live="polite" className="min-w-0">
            <p className="text-[15.5px] font-semibold text-heading">{title}</p>
            <p className="mt-0.5 text-[13.5px] leading-snug text-foreground">{body}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2.5">
          {locating ? (
            <p role="status" className="flex min-h-11 items-center text-[14.5px] font-semibold text-heading">
              {t("explore.locating")}
            </p>
          ) : found ? (
            <button type="button" onClick={chooseCities} className={SECONDARY}>
              {t("city.addCities")}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={locate}
                className={`${PRIMARY} min-h-11 flex-1 px-3! text-[14px]! whitespace-nowrap sm:px-5!`}>
                {t("city.locate")}
              </button>
              <button type="button" onClick={chooseCities} className={`${SECONDARY} flex-1 px-3! text-[14px]! whitespace-nowrap sm:px-5!`}>
                {t("city.askChoose")}
              </button>
            </>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label={web("dismiss")} className="absolute end-2 top-2 flex size-10 items-center justify-center rounded-full text-foreground-muted hover:bg-surface hover:text-heading md:static md:shrink-0">
          <CloseIcon size={16} />
        </button>
      </div>
      <CookieLine className={`${PAGE} pb-3`} />
    </section>
  );
}

function PopUp({ onClose }: { onClose: () => void }) {
  const { t, chooseCities } = useMarket();
  const { locating, locate, found, title, body } = useQuestion();
  const choose = () => {
    onClose();
    chooseCities();
  };
  return (
    <Dialog open title={title} onClose={onClose}>
      <p aria-live="polite" className="text-[15px] leading-relaxed text-foreground">
        {body}
      </p>
      <div className="mt-6 flex min-h-[104px] flex-col justify-end gap-2.5">
        {locating ? (
          <p role="status" className="m-auto text-[15px] font-semibold text-heading">
            {t("explore.locating")}
          </p>
        ) : (
          <>
            <button type="button" onClick={found ? onClose : locate} className={`${PRIMARY} w-full`}>
              {t(found ? "city.start" : "city.locate")}
            </button>
            <button type="button" onClick={choose} className={`${SECONDARY} w-full`}>
              {t(found ? "city.addCities" : "city.askChoose")}
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
