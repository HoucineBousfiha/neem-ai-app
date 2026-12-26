"use client";

import { addDays, completionKey, completionSummary, dueTasks, overdueTasks, type ScheduledRoutine, type Slot, SLOTS, toDateKey, weekOf } from "@neem/lib/routine-schedule";
import Image from "next/image";
import { useState } from "react";

import { CheckIcon, ChevronDownIcon, FlaskIcon } from "@/components/icons";
import { accountFetch, changeResource, useResource } from "@/lib/market/resource";

import { AccountFrame, SignInCard } from "../account/account-frame";
import { useMember } from "../account/member";
import { usePersonal } from "../account/personal";
import { LoadFailed, Nothing } from "../account/states";
import { useMarket } from "../context";
import { CARD, Skeleton } from "../parts";

type Routine = ScheduledRoutine & { productName: string; productBrand: string | null; productCategory: string | null; productImagePath: string | null; productPhotoUrl: string | null };
type Routines = { routines: Routine[]; completions: { routineId: string; date: string; slot: Slot }[] };

/** My routine: the week, the day's morning and evening steps, ticked here or in the app. Products and reminders are set in the app. */
export function RoutinePage() {
  const { t, web, locale, notify } = useMarket();
  const p = usePersonal();
  const member = useMember();
  const now = new Date();
  const today = toDateKey(now);
  const [selected, setSelected] = useState(today);
  const week = weekOf(selected, 1);
  const path = `routines?from=${week[0]}&to=${week[6]}`;
  const list = useResource<Routines>(path);
  const language = locale === "ar" ? "ar-u-nu-latn" : locale;
  const nameOf = (day: string, style: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString(language, style);

  const done = new Set(list.data?.completions.map((one) => completionKey(one.routineId, one.date, one.slot)));
  const routines = list.data?.routines ?? [];
  const tasks = dueTasks(routines, selected);
  const late = overdueTasks(routines, tasks, selected, today, now.getHours() * 60 + now.getMinutes(), done);
  const progress = completionSummary(tasks, selected, done);
  const future = selected > today;

  const tick = (routineId: string, slot: Slot, completed: boolean) =>
    void changeResource<Routines>(
      path,
      (data) => ({ ...data, completions: [...data.completions.filter((one) => completionKey(one.routineId, one.date, one.slot) !== completionKey(routineId, selected, slot)), ...(completed ? [{ routineId, date: selected, slot }] : [])] }),
      () => accountFetch(`routines/${routineId}/tasks`, { method: "PUT", json: { date: selected, slot, completed } }),
    ).catch(() => notify({ id: "routine", tone: "bad", title: p("schedule.taskFailedTitle"), body: p("schedule.taskFailed") }));

  const dayTitle =
    selected === today ? p("schedule.dayTodayTitle") : selected === addDays(today, 1) ? p("schedule.dayTomorrowTitle") : selected === addDays(today, -1) ? p("schedule.dayYesterdayTitle") : p("schedule.dayOtherTitle", { day: nameOf(selected, { weekday: "long" }) });

  return (
    <AccountFrame title={t("profile.routine")}>
      {member.status === "guest" ? (
        <SignInCard title={web("routineGuest")} body={web("routineGuestBody")} reason={{ kind: "skin" }} />
      ) : list.status === "error" ? (
        <LoadFailed title={p("schedule.loadFailed")} retry={() => void list.reload()} />
      ) : (
        <div className="max-w-[760px]">
          <Week week={week} selected={selected} today={today} routines={routines} done={done} onSelect={setSelected} nameOf={nameOf} />
          {list.status === "loading" ? (
            <div className="mt-6 space-y-3" aria-busy="true">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-20 rounded-xl" />
            </div>
          ) : routines.length === 0 ? (
            <div className="mt-5">
              <Nothing title={p("schedule.emptyTitle")} body={web("routineInApp")} />
            </div>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 className="text-[19px] font-semibold text-heading">{dayTitle}</h2>
                {tasks.length > 0 && !future && (
                  <p role="status" className="text-[14px] font-medium text-foreground-muted">
                    {progress.done === progress.total ? p("schedule.statusAllDone") : `${progress.done} / ${progress.total}`}
                  </p>
                )}
              </div>
              {tasks.length === 0 ? (
                <p className={`${CARD} mt-3 p-5 text-[15px] text-foreground-muted`}>{p("schedule.statusRest")}</p>
              ) : (
                SLOTS.map((slot) => {
                  const mine = tasks.filter((task) => task.slot === slot);
                  if (mine.length === 0) return null;
                  return (
                    <section key={slot} className="mt-4">
                      <h3 className="mb-2 text-[14.5px] font-semibold text-foreground-muted">{p(`schedule.${slot}`)}</h3>
                      <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
                        {mine.map((task) => {
                          const routine = routines.find((one) => one.id === task.routineId)!;
                          const checked = done.has(completionKey(task.routineId, selected, slot));
                          return (
                            <Step
                              key={task.routineId}
                              routine={routine}
                              checked={checked}
                              late={late.some((one) => one.routineId === task.routineId && one.slot === slot)}
                              future={future}
                              label={p(checked ? "schedule.markNotDone" : "schedule.markDone", { product: routine.productName, slot: p(`schedule.${slot}`) })}
                              onChange={() => tick(task.routineId, slot, !checked)}
                            />
                          );
                        })}
                      </ul>
                    </section>
                  );
                })
              )}
              <p className="mt-6 text-[14px] text-foreground-muted">{web("routineInApp")}</p>
            </>
          )}
        </div>
      )}
    </AccountFrame>
  );
}

function Week({ week, selected, today, routines, done, onSelect, nameOf }: { week: string[]; selected: string; today: string; routines: Routine[]; done: ReadonlySet<string>; onSelect: (day: string) => void; nameOf: (day: string, style: Intl.DateTimeFormatOptions) => string }) {
  const p = usePersonal();
  const arrow = "flex size-10 shrink-0 items-center justify-center rounded-full text-foreground-muted hover:bg-surface-muted hover:text-heading";
  return (
    <div className="flex items-center gap-1 max-sm:-mx-2">
      <button type="button" aria-label={p("schedule.previousWeek")} title={p("schedule.previousWeek")} onClick={() => onSelect(addDays(selected, -7))} className={arrow}>
        <ChevronDownIcon size={18} className="rotate-90 rtl:-rotate-90" />
      </button>
      <ul className="grid min-w-0 flex-1 grid-cols-7 gap-1">
        {week.map((day) => {
          const { done: count, total } = completionSummary(dueTasks(routines, day), day, done);
          const on = day === selected;
          const date = nameOf(day, { weekday: "long", day: "numeric", month: "long" });
          return (
            <li key={day}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={total > 0 ? p("schedule.dayLabel", { date, done: count, total }) : p("schedule.dayLabelEmpty", { date })}
                onClick={() => onSelect(day)}
                className={`flex h-[72px] w-full flex-col items-center justify-center gap-0.5 rounded-xl border text-center ${on ? "border-brand bg-brand text-on-brand" : `bg-surface hover:border-mark ${day === today ? "border-mark text-heading" : "border-line text-foreground"}`}`}>
                <span className={`max-w-full truncate px-0.5 text-[12px] ${on ? "text-on-brand/80" : "text-foreground-muted"}`}>{nameOf(day, { weekday: "short" })}</span>
                <span className="text-[17px] leading-tight font-semibold">{Number(day.slice(8))}</span>
                <span className={`h-1.5 w-5 overflow-hidden rounded-full ${total === 0 ? "" : on ? "bg-on-brand/30" : "bg-line"}`}>
                  {total > 0 && <span className={`block h-full rounded-full ${on ? "bg-on-brand" : "bg-mark"}`} style={{ width: `${(count / total) * 100}%` }} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" aria-label={p("schedule.nextWeek")} title={p("schedule.nextWeek")} onClick={() => onSelect(addDays(selected, 7))} className={arrow}>
        <ChevronDownIcon size={18} className="-rotate-90 rtl:rotate-90" />
      </button>
    </div>
  );
}

/** One product to use: the whole row ticks it. A day still to come can only be looked at. */
function Step({ routine, checked, late, future, label, onChange }: { routine: Routine; checked: boolean; late: boolean; future: boolean; label: string; onChange: () => void }) {
  const p = usePersonal();
  return (
    <li>
      <button type="button" role="checkbox" aria-checked={checked} aria-label={label} disabled={future} onClick={onChange} className="flex min-h-[76px] w-full items-center gap-3.5 px-4 py-3 text-start enabled:hover:bg-surface-muted sm:px-5">
        <span className="relative flex size-[52px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--neem-stage)] text-mark">
          {routine.productImagePath ? (
            <Image src={routine.productImagePath} alt="" fill sizes="52px" className="object-cover" />
          ) : routine.productPhotoUrl ? (
            // The person's own photo, signed at its size.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={routine.productPhotoUrl} alt="" className="size-full object-cover" />
          ) : (
            <FlaskIcon size={22} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className={`line-clamp-2 text-[15.5px] leading-snug font-medium rtl:text-right ${checked ? "text-foreground-muted" : "text-heading"}`}>
            {routine.productName}
          </span>
          <span className={`block text-[13px] ${late ? "font-medium text-danger" : "text-foreground-muted"}`}>
            {late ? p("schedule.overdue") : checked ? p("schedule.statusDone") : future ? p("schedule.upcoming") : (routine.productBrand ?? p("schedule.statusPending"))}
          </span>
        </span>
        {!future && (
          <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${checked ? "border-brand bg-brand text-on-brand" : "border-foreground-subtle"}`}>
            {checked && <CheckIcon size={16} strokeWidth={2.4} />}
          </span>
        )}
      </button>
    </li>
  );
}
