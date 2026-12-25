import type { OrderStatus } from "@neem/marketplace";

import { CheckIcon, CloseIcon } from "@/components/icons";

export type Step = { status: OrderStatus; label: string; date: string | null; done: boolean };

/** An order's way to the door: down the page on a phone, across it from a tablet up. `ended`: the last step closed it. */
export function OrderSteps({ steps, current, ended = false }: { steps: Step[]; current: OrderStatus | undefined; ended?: boolean }) {
  return (
    <ol className="sm:grid sm:auto-cols-fr sm:grid-flow-col">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const stop = ended && last;
        return (
          <li key={step.status} aria-current={step.status === current ? "step" : undefined} className="flex gap-3 sm:block">
            <span className="flex flex-col items-center sm:flex-row">
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${stop ? "border-[1.5px] border-danger text-danger" : step.done ? "bg-brand text-on-brand" : "border-[1.5px] border-foreground-subtle/50 text-transparent"}`}>
                {stop ? <CloseIcon size={13} strokeWidth={2.2} /> : <CheckIcon size={15} strokeWidth={2.2} />}
              </span>
              {!last && <span className={`my-1 min-h-4 w-0.5 flex-1 rounded-full sm:mx-2 sm:my-0 sm:h-0.5 sm:min-h-0 sm:w-auto ${steps[index + 1]!.done ? "bg-mark" : "bg-line"}`} />}
            </span>
            <span className={`block pt-0.5 text-[15px] sm:pt-2.5 sm:pe-3 sm:pb-0 sm:text-[14.5px] ${last ? "" : "pb-3"} ${stop ? "text-danger" : step.done ? "text-heading" : "text-foreground-muted"} ${step.status === current ? "font-semibold" : ""}`}>
              {step.label}
              {step.date && <span className="block text-[12.5px] font-normal text-foreground-muted">{step.date}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
