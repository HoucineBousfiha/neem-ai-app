"use client";

import { decisionsFor, REPORT_KINDS, type ReportDecision, type ReportIssue, type ReportKind } from "@neem/marketplace";
import Link from "next/link";
import { useState } from "react";

import { type AdminReport, type AdminReportsResponse, type AdminReportTab, formatDay, formatWhen } from "@/lib/admin-api";
import { report as words } from "@/lib/i18n/app/en";

import { useAdminChange, useAdminData, useView } from "./data";
import { LANGUAGES, statusLabel } from "./labels";
import { ReviewerForm } from "./reviews";
import { Actions, Block, Button, type Column, DataTable, Facts, failureText, inputClass, Panel, Pill, ReasonForm, Tabs, Thumb, Toolbar } from "./ui";

const TABS: { id: AdminReportTab; label: string }[] = [
  { id: "open", label: "Waiting" },
  { id: "decided", label: "Decided" },
];
const KINDS: Record<ReportKind, string> = {
  product: "Product",
  shop: "Shop",
  review: "Review",
  message: "Chat message",
  chat: "Conversation",
  simulation: "AI simulation",
  summary: "AI summary",
  profile: "AI skin profile",
  analysis: "AI product analysis",
  relevance: "AI relevance",
  assistant: "Neem Assistant reply",
  general: "Problem with Neem",
};
const DECIDED: Record<ReportDecision, string> = { dismiss: "Nothing was wrong", handle: "Handled", remove: "Taken down", keep: "Kept as it is", stop: "No longer shared", fixed: "Fixed" };
/** Still showing to people: only then is there something to take down. */
const SHOWING = ["published", "approved", "visible"];
const PLATFORMS: Record<string, string> = { ios: "iPhone app", android: "Android app", web: "Website" };

const issueLabel = (kind: ReportKind, issue: ReportIssue) => (kind === "general" ? words.topics[issue as keyof typeof words.topics] : words.issues[issue as keyof typeof words.issues]);
const issuesOf = (report: AdminReport) => report.issues.map((issue) => issueLabel(report.kind, issue)).join(" · ");
const nameOf = ({ kind, seen }: AdminReport) =>
  kind === "review" || kind === "message"
    ? `${seen.by ?? "A"}${seen.by ? "'s" : ""} ${kind}`
    : kind === "chat"
      ? `Conversation with ${seen.by ?? "someone"}`
      : ([kind === "shop" ? null : seen.by, seen.title].filter(Boolean).join(" ") || KINDS[kind]);
/** "eye_cream" is "Eye cream". */
const readable = (value: string | null) => (value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ") : "Not read");
const sentryLink = (ref: string) => `https://imhcndev.sentry.io/issues/feedback/?query=${encodeURIComponent(`report.id:${ref}`)}`;

/** Where the reported thing is managed. */
function placeOf({ kind, seen, subject, now }: AdminReport): { href: string; label: string } | null {
  const q = encodeURIComponent(seen.title ?? "");
  if (now === null || !subject.id) return null;
  if (kind === "product") return { href: `/admin/catalog?q=${q}&id=${subject.id}`, label: "Open in the catalog" };
  if (kind === "shop") return { href: `/admin/shops?tab=all&q=${q}&id=${subject.id}`, label: "Open the shop" };
  if (kind === "review") return { href: `/admin/reviews?${now === "hidden" ? "tab=hidden&" : ""}q=${q}&id=${subject.id}`, label: "Open in Reviews" };
  return null;
}

const COLUMNS: Column<AdminReport>[] = [
  {
    key: "what",
    label: "What",
    render: (report) => (
      <span className="flex items-center gap-3">
        {report.seen.image && <Thumb src={report.seen.image} />}
        <span className="min-w-0">
          <span dir="auto" className="font-medium text-heading">
            {nameOf(report)}
          </span>
          <span dir="auto" className="line-clamp-1 max-w-[46ch] text-[12.5px] text-foreground-muted">
            {report.kind === "general" ? report.reports[0]!.note : KINDS[report.kind]}
          </span>
        </span>
      </span>
    ),
  },
  { key: "issue", label: "Problem", render: issuesOf },
  { key: "count", label: "Reports", sort: (report) => report.reports.length, render: (report) => report.reports.length, className: "tabular-nums" },
  { key: "last", label: "Last one", sort: (report) => report.lastAt, render: (report) => formatDay(report.lastAt), className: "whitespace-nowrap" },
];
const DECIDED_COLUMNS: Column<AdminReport>[] = [
  ...COLUMNS.slice(0, 3),
  { key: "decision", label: "Decision", render: ({ decided }) => decided && DECIDED[decided.decision] },
  { key: "decided", label: "Decided", sort: ({ decided }) => decided?.at ?? "", render: ({ decided }) => decided && formatDay(decided.at), className: "whitespace-nowrap" },
];

/**
 * Everything people report (PLAN.md 7.11), from the app and the website: products, shops, reviews, AI
 * results and problems with Neem. One line per thing, with everyone's reports; one decision for all.
 * Each report is in Sentry too, where the device, the screenshot and the replay are.
 */
export function ReportsAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "open";
  const about = REPORT_KINDS.find((kind) => kind === view.get("about")) ?? null;
  const path = `admin/reports?tab=${tab}`;
  const { data, error, reload } = useAdminData<AdminReportsResponse>(path);
  const rows = data?.reports.filter((report) => !about || report.kind === about) ?? null;
  const selected = data?.reports.find((report) => report.id === view.id) ?? null;
  const count = (kind: ReportKind) => data?.reports.filter((report) => report.kind === kind).length ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "open" ? null : id, id: null })} />
        <select aria-label="What was reported" value={about ?? ""} onChange={(event) => view.set({ about: event.target.value || null, id: null })} className={`${inputClass} cursor-pointer py-1.5`}>
          <option value="">Everything{data ? ` (${data.reports.length})` : ""}</option>
          {REPORT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KINDS[kind]}
              {data ? ` (${count(kind)})` : ""}
            </option>
          ))}
        </select>
      </Toolbar>
      <DataTable
        label="Reports"
        columns={tab === "open" ? COLUMNS : DECIDED_COLUMNS}
        rows={rows}
        loadFailed={error}
        onRetry={reload}
        selected={view.id}
        onOpen={(report) => view.open(report.id)}
        empty={about ? `Nothing here about: ${KINDS[about]}.` : tab === "open" ? "No reports waiting." : "Nothing decided yet."}
      />
      {selected && <ReportPanel key={selected.id} report={selected} path={path} onClose={view.close} />}
    </div>
  );
}

const BUTTONS: Record<ReportDecision, string> = {
  dismiss: "Nothing is wrong",
  handle: "Mark as handled",
  remove: "Take down",
  keep: "It's right, share it again",
  stop: "Stop sharing",
  fixed: "Mark as fixed",
};
const REMOVE: Partial<Record<ReportKind, { button: string; ask: string; placeholder: string; done: string }>> = {
  product: { button: "Hide product", ask: "Why hide it? Kept in the admin record. No shop can sell it while it is hidden.", placeholder: "e.g. Counterfeit, confirmed by the brand", done: "is hidden" },
  shop: { button: "Suspend shop", ask: "Why suspend it? The shop reads this.", placeholder: "e.g. Several buyers received counterfeit products", done: "is suspended" },
  message: { button: "Remove message", ask: "Why remove it? Kept in the admin record. Both sides then read that Neem removed it.", placeholder: "e.g. Threatens the buyer", done: "is removed" },
  review: { button: "Hide review", ask: "Why hide it? Kept in the admin record; the buyer isn't told.", placeholder: "e.g. Insults the shop owner", done: "is hidden" },
};

function ReportPanel({ report, path, onClose }: { report: AdminReport; path: string; onClose: () => void }) {
  const change = useAdminChange();
  const [asking, setAsking] = useState<"remove" | "person" | null>(null);
  const { kind, seen, scan, decided } = report;
  const name = nameOf(report);
  const place = placeOf(report);
  const remove = REMOVE[kind];
  const decisions = decisionsFor(kind, scan?.kind).filter((decision) => decision !== "remove" || SHOWING.includes(report.now ?? ""));

  const decide = (decision: ReportDecision, reason?: string) => {
    onClose();
    void change<AdminReportsResponse>({
      path: `admin/reports/${report.id}/decide`,
      body: { decision, ...(reason && { reason }) },
      change: { path, to: (data) => ({ reports: data.reports.filter((item) => item.id !== report.id) }) },
      done:
        decision === "remove"
          ? `${name} ${remove!.done}.`
          : decision === "dismiss"
            ? "The report is closed: nothing was wrong."
            : decision === "handle"
              ? "The report is marked as handled."
              : decision === "stop"
                ? `${name} is no longer shared between people.`
                : decision === "fixed"
                  ? `${name} is marked as fixed.`
                  : scan?.kind === "scan"
                    ? `${name} is shared again.`
                    : `${name} stays as it is.`,
      failed: (err) => failureText(err, `The report about ${name}`),
      refresh: decision === "remove" ? ["admin/catalog", "admin/shops", "admin/reviews"] : [],
    });
  };
  const label = (decision: ReportDecision) => (decision === "remove" ? remove!.button : decision === "keep" && scan?.kind === "listing" ? BUTTONS.dismiss : BUTTONS[decision]);
  const look = (decision: ReportDecision) => (decision === "remove" || decision === "stop" ? "danger" : decision === "handle" || decision === "fixed" || (decision === "keep" && scan?.kind === "scan") ? "primary" : "secondary");

  return (
    <Panel
      title={<span dir="auto">{name}</span>}
      subtitle={`${name === KINDS[kind] ? "Reported" : `${KINDS[kind]}, reported`} ${report.reports.length === 1 ? "once" : `${report.reports.length} times`}`}
      onClose={onClose}
      actions={
        decided ? undefined : asking === "person" ? (
          <ReviewerForm review={{ id: report.subject.id!, by: seen.by ?? "This person", blocked: report.reviewerBlocked }} onSent={onClose} onCancel={() => setAsking(null)} />
        ) : asking ? (
          <ReasonForm label={remove!.ask} placeholder={remove!.placeholder} confirm={remove!.button} danger onConfirm={(reason) => decide("remove", reason)} onCancel={() => setAsking(null)} />
        ) : (
          <Actions>
            {[...decisions].sort((a, b) => Number(look(b) === "primary") - Number(look(a) === "primary")).map((decision) => (
              <Button key={decision} kind={look(decision)} onClick={() => (decision === "remove" ? setAsking("remove") : decide(decision))}>
                {label(decision)}
              </Button>
            ))}
            {kind === "review" && report.now !== null && !report.reviewerBlocked && (
              <Button kind="danger" onClick={() => setAsking("person")}>
                Block this person
              </Button>
            )}
          </Actions>
        )
      }>
      {decided && (
        <p className="text-[14px] text-foreground">
          <span className="font-semibold text-heading">{DECIDED[decided.decision]}</span>
          {decided.by && ` by ${decided.by}`}, {formatWhen(decided.at)}
          {decided.note && (
            <span dir="auto" className="mt-1 block text-foreground-muted">
              {decided.note}
            </span>
          )}
        </p>
      )}

      {kind !== "general" && (
        <Block title="What was reported">
          <div className="flex flex-col gap-3">
            {seen.image && (
              // Private photos come signed: read as they are.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={seen.image} alt="" className="max-h-72 w-full rounded-lg bg-surface-muted object-contain" />
            )}
            {(kind === "review" || kind === "simulation" || kind === "summary") && seen.title && (
              <p className="text-[13.5px] text-foreground-muted">
                {kind === "review" ? "About " : "Made with "}
                <bdi>{seen.title}</bdi>
                {seen.rating !== undefined && `, ${seen.rating} out of 5`}
                {kind === "simulation" && seen.day !== undefined && `, day ${seen.day}`}
              </p>
            )}
            {seen.text ? (
              <p dir="auto" className="whitespace-pre-line text-[14.5px] leading-relaxed text-foreground">
                {seen.text}
              </p>
            ) : (
              kind === "review" && <p className="text-[14px] text-foreground-muted">Stars only, no text.</p>
            )}
            {seen.reading && (
              <Facts
                items={[
                  ["Product", [seen.reading.brand, seen.reading.name].filter(Boolean).join(" ") || "No name read"],
                  ["Type", readable(seen.reading.category)],
                  ["Ingredients", seen.reading.ingredients.length > 0 ? <span dir="ltr">{seen.reading.ingredients.join(", ")}</span> : "None read"],
                  ["Actives", seen.reading.actives.length > 0 ? <span dir="ltr">{seen.reading.actives.join(", ")}</span> : "None read"],
                  ["Claims", seen.reading.claims.length > 0 ? <span dir="auto">{seen.reading.claims.join(", ")}</span> : "None read"],
                ]}
              />
            )}
            {place && (
              <p className="flex flex-wrap items-center gap-2.5 text-[13.5px]">
                <Link className="text-mark hover:underline" href={place.href}>
                  {place.label}
                </Link>
                <Pill tone={SHOWING.includes(report.now!) ? "neutral" : "warn"}>{report.now === "visible" ? "Visible" : statusLabel(report.now!) || report.now}</Pill>
                {report.reviewerBlocked && <Pill tone="bad">Writer blocked</Pill>}
              </p>
            )}
          </div>
        </Block>
      )}

      {scan && !decided && (
        <p className="text-[13.5px] text-foreground-muted">
          {scan.kind === "scan" ? (
            <>Other people who scan {scan.product.name} would get this analysis too. It is held back for now: each person gets their own reading of the label. Stop sharing keeps it that way.</>
          ) : (
            <>
              This is a product of the marketplace, still on sale and still simulated. If the person is right,{" "}
              <Link className="text-mark hover:underline" href={`/admin/catalog?q=${encodeURIComponent(scan.product.slug ?? scan.product.name)}&id=${scan.product.id}`}>
                fix the product
              </Link>
              , then mark this as fixed.
            </>
          )}
        </p>
      )}

      <Block title={report.reports.length === 1 ? "The report" : "The reports"}>
        <ul className="divide-y divide-line">
          {report.reports.map((one) => (
            <li key={one.id} className="py-3 first:pt-0 last:pb-0">
              <p className="text-[14px] font-medium text-heading">{issueLabel(kind, one.issue)}</p>
              {one.note && (
                <p dir="auto" className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-foreground">
                  {one.note}
                </p>
              )}
              <p className="mt-1 text-[12.5px] text-foreground-muted">
                {one.from ? (
                  one.from.email ? (
                    <Link className="text-mark hover:underline" href={`/admin/users?q=${encodeURIComponent(one.from.email)}`}>
                      {one.from.name ?? one.from.email}
                    </Link>
                  ) : (
                    (one.from.name ?? "A member")
                  )
                ) : (
                  "Someone without an account"
                )}
                {", "}
                {formatWhen(one.at)}
              </p>
              <p className="mt-0.5 text-[12.5px] text-foreground-muted">
                {[PLATFORMS[one.platform] ?? one.platform, one.appVersion && `version ${one.appVersion}`, LANGUAGES[one.locale] ?? one.locale].filter(Boolean).join(", ")}
                {one.sentryRef && (
                  <>
                    {" · "}
                    <a className="text-mark hover:underline" href={sentryLink(one.sentryRef)} target="_blank" rel="noopener noreferrer">
                      Open in Sentry
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      </Block>
    </Panel>
  );
}
