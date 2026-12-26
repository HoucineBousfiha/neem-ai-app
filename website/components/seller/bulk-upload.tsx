"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CheckIcon } from "@/components/icons";
import { CARD, FIELD, SECONDARY, Skeleton, TEXT_LINK } from "@/components/market/parts";
import { ApiError, postInit } from "@/lib/seller/api";
import { exampleWorkbook, readSheet } from "@/lib/seller/sheet";
import {
  BULK_COLUMNS,
  BULK_MATCH_BATCH,
  BULK_REQUIRED,
  BULK_SAVE_BATCH,
  type BulkColumn,
  type BulkItem,
  type BulkLine,
  type BulkMapping,
  type BulkMatches,
  type BulkRow,
  type BulkSaved,
  type BulkState,
  currentLine,
  findColumns,
  isReady,
  itemLine,
  itemProduct,
  itemStates,
  keepFormerPrice,
  mappingReady,
  matchSize,
  MAX_BULK_ROWS,
  parseTable,
  readRows,
  startItem,
} from "@/neem/shared/marketplace/bulk";
import { formatMad } from "@/neem/shared/marketplace/money";

import { Amount, AREA, Field, StepFrame, useLeave } from "./fields";
import { LoadFailed, Pill, Thumb } from "./parts";
import { CatalogMatchList } from "./product-draft-parts";
import { sendTwice, useSeller, useShopData } from "./seller-context";

type List = { rows: BulkRow[]; formerPrice: boolean };

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values[key] ?? ""));

/**
 * A shop's whole price list at once (PLAN.md 7.6): pasted or from a file, each line matched to Neem's
 * catalog and checked by the seller, then saved together. What the list leaves out stays as it is.
 */
export function BulkUpload() {
  const { href } = useSeller();
  const router = useRouter();
  const [text, setText] = useState("");
  const [list, setList] = useState<List | null>(null);
  const close = () => router.push(href("/seller/products"));
  if (list) return <CheckStep list={list} onBack={() => setList(null)} onClose={close} />;
  return <BringStep text={text} setText={setText} onRead={setList} onClose={close} />;
}

function BringStep({ text, setText, onRead, onClose }: { text: string; setText: (text: string) => void; onRead: (list: List) => void; onClose: () => void }) {
  const { w, locale, say } = useSeller();
  const s = w.bulk;
  const [file, setFile] = useState<{ name: string; table: string[][] } | null>(null);
  const [chosen, setChosen] = useState<BulkMapping>({});
  const [tried, setTried] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const table = useMemo(() => file?.table ?? parseTable(text), [file, text]);
  const { header, mapping: named } = useMemo(() => findColumns(table), [table]);
  const mapping: BulkMapping = { ...named, ...chosen };
  const unknown = table.length > 0 && !mappingReady(named);
  const rows = mappingReady(mapping) ? readRows(table, header, mapping) : [];
  const { tryLeave, question } = useLeave(text.trim() !== "" || file !== null, onClose);

  const problem =
    table.length === 0 ? s.empty : !mappingReady(mapping) ? s.columnsError : rows.length === 0 ? s.empty : rows.length > MAX_BULK_ROWS ? fill(s.tooMany, { max: MAX_BULK_ROWS, count: rows.length }) : null;

  const take = async (picked: File | undefined) => {
    if (!picked) return;
    try {
      const found = await readSheet(picked, locale);
      if (found.length === 0) throw new Error("empty");
      setChosen({});
      setTried(false);
      setFile({ name: picked.name, table: found });
    } catch {
      say({ id: "bulk", tone: "bad", title: s.unreadable, body: s.unreadableBody });
    }
  };

  const download = () => {
    const url = URL.createObjectURL(exampleWorkbook(locale, s.exampleRow));
    const link = Object.assign(document.createElement("a"), { href: url, download: `${s.exampleFile}.xlsx` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <>
      <StepFrame
        step={1}
        total={2}
        title={s.title}
        subtitle={s.subtitle}
        onClose={tryLeave}
        error={tried && problem !== null && problem}
        onNext={() => {
          setTried(true);
          if (!problem) onRead({ rows, formerPrice: mapping.compareAtPrice !== undefined });
        }}>
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            if (event.dataTransfer.files.length === 0) return;
            event.preventDefault();
            void take(event.dataTransfer.files[0]);
          }}
          className="space-y-5">
          {file ? (
            <div className={`${CARD} flex items-center gap-4 p-4 sm:p-5`}>
              <p className="min-w-0 flex-1">
                <bdi className="block truncate text-[15px] font-semibold text-heading">{file.name}</bdi>
                {rows.length > 0 && <span className="text-[14px] text-foreground-muted">{fill(s.found, { count: rows.length })}</span>}
              </p>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setChosen({});
                }}
                className={`shrink-0 text-[14px] ${TEXT_LINK}`}>
                {w.remove}
              </button>
            </div>
          ) : (
            <Field label={s.paste} hint={rows.length > 0 ? fill(s.found, { count: rows.length }) : s.pasteHint}>
              {(ids) => (
                <textarea
                  {...ids}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setChosen({});
                  }}
                  placeholder={s.placeholder}
                  dir="auto"
                  wrap="off"
                  spellCheck={false}
                  className={`${AREA} min-h-[200px] overflow-auto text-[14px] rtl:placeholder:text-right`}
                />
              )}
            </Field>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <button type="button" onClick={() => picker.current?.click()} className={SECONDARY}>
              {s.choose}
            </button>
            <span className="text-[13.5px] text-foreground-muted">
              <bdi>{s.fileHint}</bdi>
            </span>
            <button type="button" onClick={download} className={`text-[14px] sm:ms-auto ${TEXT_LINK}`}>
              {s.example}
            </button>
            <input
              ref={picker}
              type="file"
              hidden
              accept=".xlsx,.csv,.tsv,.txt"
              onChange={(event) => {
                void take(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>
          {unknown && <Columns table={table} header={header} mapping={mapping} onChange={(column, place) => setChosen((now) => ({ ...now, [column]: place }))} />}
        </div>
      </StepFrame>
      {question}
    </>
  );
}

/** When the header isn't one Neem knows: the seller says which column is which. */
function Columns({ table, header, mapping, onChange }: { table: string[][]; header: number | null; mapping: BulkMapping; onChange: (column: BulkColumn, place: number | undefined) => void }) {
  const { w } = useSeller();
  const s = w.bulk;
  const shown = table[header ?? 0]!;
  const width = Math.max(...table.slice(0, 20).map((row) => row.length));
  const label = (place: number) => (shown[place] ? `${place + 1}. ${shown[place].slice(0, 40)}` : fill(s.column, { n: place + 1 }));
  return (
    <section className={`${CARD} p-4 sm:p-5`}>
      <h2 className="text-[16px] font-semibold text-heading">{s.columnsTitle}</h2>
      <p className="mt-1 text-[14px] text-foreground-muted">{s.columnsBody}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[...BULK_REQUIRED, ...BULK_COLUMNS.filter((column) => !BULK_REQUIRED.includes(column))].map((column) => (
          <Field key={column} label={s.cols[column]}>
            {(ids) => (
              <select {...ids} value={mapping[column] ?? ""} onChange={(event) => onChange(column, event.target.value === "" ? undefined : Number(event.target.value))} className={FIELD}>
                <option value="">{BULK_REQUIRED.includes(column) ? "–" : s.noColumn}</option>
                {Array.from({ length: width }, (_, place) => (
                  <option key={place} value={place}>
                    {label(place)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ))}
      </div>
    </section>
  );
}

type Group = "check" | "ready" | "missing" | "same";
const GROUPS: Group[] = ["check", "ready", "missing", "same"];
const groupOf = (state: BulkState): Group => (state === "missing" ? "missing" : state === "same" ? "same" : isReady(state) ? "ready" : "check");
/** Its section is set once: a row never jumps away while it is being fixed. */
type Item = BulkItem & { group: Group };

function CheckStep({ list, onBack, onClose }: { list: List; onBack: () => void; onClose: () => void }) {
  const { t, w, say } = useSeller();
  const { api, shop, loadProducts } = useShopData();
  const s = w.bulk;
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tried, setTried] = useState(false);

  const load = useCallback(() => {
    const batches: BulkRow[][] = [];
    for (let i = 0; i < list.rows.length; i += BULK_MATCH_BATCH) batches.push(list.rows.slice(i, i + BULK_MATCH_BATCH));
    return Promise.all(batches.map((rows) => sendTwice(() => api<BulkMatches>("my-shop/bulk/match", postInit({ rows: rows.map(({ brand, name }) => ({ brand, name })) })))))
      .then((answers) => {
        const matches = answers.flatMap((answer) => answer.matches);
        const found = list.rows.map((row, index) => startItem(row, matches[index] ?? [], list.formerPrice));
        const states = itemStates(found);
        setItems(found.map((item, index) => ({ ...item, group: groupOf(states[index]!) })));
      })
      .catch(() => setFailed(true));
  }, [api, list]);
  useEffect(() => {
    void load();
  }, [load]);

  const change = useCallback((row: number, next: Partial<BulkItem>) => {
    setTried(false);
    setItems(
      (now) =>
        now?.map((item) => {
          if (item.row !== row) return item;
          const changed = { ...item, result: null, ...next };
          return next.variantId && !list.formerPrice ? { ...changed, ...keepFormerPrice(changed) } : changed;
        }) ?? null,
    );
  }, [list.formerPrice]);

  const states = useMemo(() => (items ? itemStates(items) : []), [items]);
  const waits = (item: Item) => !item.skip && item.result !== "saved" && item.result !== "sending" && item.result !== "hidden" && item.result !== "not_found";
  const ready = items?.filter((item, index) => waits(item) && isReady(states[index]!)) ?? [];
  const toCheck = items?.filter((item, index) => waits(item) && states[index] !== "hidden" && groupOf(states[index]!) === "check").length ?? 0;
  const sending = items?.some((item) => item.result === "sending") ?? false;
  const savedAny = items?.some((item) => item.result === "saved") ?? false;
  const over = !sending && savedAny && ready.length === 0 && toCheck === 0;
  const { tryLeave, question } = useLeave(!over && items !== null && (ready.length > 0 || toCheck > 0 || sending), onClose);

  const setResults = (results: Map<number, BulkItem["result"]>) => setItems((now) => now?.map((item) => (results.has(item.row) ? { ...item, result: results.get(item.row)! } : item)) ?? null);

  const send = async (lines: { row: number; line: BulkLine }[]) => {
    setResults(new Map(lines.map(({ row }) => [row, "sending"])));
    const lost: typeof lines = [];
    let refused = 0;
    let error: unknown = null;
    for (let i = 0; i < lines.length; i += BULK_SAVE_BATCH) {
      const part = lines.slice(i, i + BULK_SAVE_BATCH);
      try {
        const { results } = await sendTwice(() => api<BulkSaved>("my-shop/bulk", postInit({ lines: part.map(({ line }) => line) })));
        refused += results.filter((result) => result !== "saved").length;
        setResults(new Map(part.map(({ row }, index) => [row, results[index] ?? "failed"])));
      } catch (err) {
        error = err;
        lost.push(...part);
        setResults(new Map(part.map(({ row }) => [row, "failed"])));
      }
    }
    loadProducts();
    const done = lines.length - lost.length - refused;
    if (lost.length > 0) say({ id: "bulk", tone: "bad", title: s.failTitle, body: t(error instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"), action: { label: t("alerts.retry"), run: () => void send(lost) } });
    else if (refused > 0) say({ id: "bulk", tone: "bad", title: s.failTitle, body: fill(s.doneBody, { count: done }) });
    else say({ id: "bulk", tone: "good", title: s.doneTitle, body: fill(s.doneBody, { count: done }) });
  };

  const summary = (group: Group) => ({ check: s.toCheck, ready: s.ready, missing: s.missing, same: s.same })[group];
  return (
    <>
      <StepFrame
        wide
        step={2}
        total={2}
        title={s.checkTitle}
        subtitle={s.checkSubtitle}
        onBack={savedAny || sending ? undefined : onBack}
        onClose={tryLeave}
        next={over ? s.finish : fill(s.save, { count: ready.length })}
        error={tried && ready.length === 0 && s.nothing}
        note={!over && toCheck > 0 && fill(s.waiting, { count: toCheck })}
        onNext={
          !items || sending
            ? undefined
            : over
              ? onClose
              : () => {
                  setTried(ready.length === 0);
                  if (ready.length > 0) void send(ready.map((item) => ({ row: item.row, line: itemLine(item) })));
                }
        }>
        {failed ? (
          <LoadFailed
            text={s.matchFailed}
            onRetry={() => {
              setFailed(false);
              void load();
            }}
          />
        ) : !items ? (
          <div role="status" aria-label={s.matching} className="space-y-4">
            {list.rows.slice(0, 5).map((row) => (
              <Skeleton key={row.row} className="h-[104px] rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {shop && shop.status !== "approved" && shop.status !== "suspended" && <p className="rounded-xl bg-highlight px-4 py-3 text-[14.5px] text-heading">{t("market.listing.shopPendingNote")}</p>}
            {GROUPS.map((group) => {
              const count = items.filter((item) => item.group === group).length;
              if (count === 0) return null;
              return (
                <section key={group} aria-label={summary(group)}>
                  <h2 className="flex items-center gap-2 text-[18px] font-semibold text-heading">
                    {summary(group)}
                    <span className="text-[15px] font-medium text-foreground-muted tabular-nums">{count}</span>
                  </h2>
                  {group === "missing" && <p className="mt-1 text-[14px] text-foreground-muted">{s.missingHint}</p>}
                  <ul className={`${CARD} mt-3 divide-y divide-line overflow-hidden`}>
                    {items.map((item, index) => item.group === group && <Row key={item.row} item={item} state={states[index]!} onChange={change} />)}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </StepFrame>
      {question}
    </>
  );
}

const Row = memo(function Row({ item, state, onChange }: { item: Item; state: BulkState; onChange: (row: number, next: Partial<BulkItem>) => void }) {
  const { t, w, locale, href } = useSeller();
  const s = w.bulk;
  const set = (next: Partial<BulkItem>) => onChange(item.row, next);
  const product = itemProduct(item);
  const now = currentLine(item);
  const settled = item.result === "saved" || item.result === "sending" || item.result === "hidden" || item.result === "not_found";
  const written = [item.brand, item.name, item.size].filter(Boolean).join(" · ");
  const problem: Partial<Record<BulkState, string>> = {
    hidden: s.hidden,
    size: s.chooseSize,
    price: t("market.listing.priceError"),
    compare: t("market.listing.compareError"),
    stock: t("market.listing.stockError"),
    twice: s.twice,
  };
  const pill =
    item.result === "saved" ? (
      <Pill tone="good">{s.saved}</Pill>
    ) : item.result === "sending" ? (
      <Pill>{t("market.listing.saving")}…</Pill>
    ) : item.result === "failed" ? (
      <Pill tone="bad">{s.failed}</Pill>
    ) : item.skip ? (
      <Pill>{s.leftOut}</Pill>
    ) : null;
  const refusal = item.result === "hidden" ? s.hidden : item.result === "not_found" ? s.gone : null;

  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-foreground-muted">
        <span className="shrink-0 font-medium tabular-nums">{fill(s.line, { n: item.row })}</span>
        <bdi className="min-w-0 flex-1 truncate rtl:text-right">{written}</bdi>
        {pill}
        {!settled && state !== "missing" && (
          <button type="button" onClick={() => set({ skip: !item.skip })} className={`shrink-0 text-[13.5px] ${TEXT_LINK}`}>
            {item.skip ? s.putBack : s.leaveOut}
          </button>
        )}
      </div>
      {item.skip ? null : !product ? (
        state === "missing" ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
            {/* In a new tab: this list stays open. */}
            <Link href={`${href("/seller/products/add")}?name=${encodeURIComponent([item.brand, item.name].filter(Boolean).join(" "))}`} target="_blank" className={SECONDARY}>
              {s.add}
            </Link>
            {item.options.length > 0 && (
              <button type="button" onClick={() => set({ none: false })} className={`text-[14px] ${TEXT_LINK}`}>
                {s.seeOptions}
              </button>
            )}
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-[15px] font-semibold text-heading">{t("market.listing.isItOne")}</p>
            <div className="mt-2">
              <CatalogMatchList
                products={item.options.map((option) => ({ ...option, sizes: option.variants.map((variant) => variant.label), listed: false, inReview: false }))}
                onPick={(slug) => set({ slug, variantId: matchSize(item, item.options.find((option) => option.slug === slug)!.variants)?.id ?? null })}
              />
            </div>
            <button type="button" onClick={() => set({ none: true })} className={`${SECONDARY} mt-3`}>
              {s.none}
            </button>
          </div>
        )
      ) : (
        <div className="mt-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <Thumb imagePath={product.imagePath} icon={product.icon} size={56} />
            <div className="min-w-0">
              <p className="truncate text-[13px] text-foreground-muted">{product.brand}</p>
              <p dir="auto" className="line-clamp-2 text-[15px] leading-snug font-semibold text-heading rtl:text-right">
                {product.name}
              </p>
              {!settled && (
                <button type="button" onClick={() => set({ slug: null, variantId: null })} className={`mt-0.5 text-start text-[13.5px] ${TEXT_LINK}`}>
                  {s.notThis}
                </button>
              )}
            </div>
          </div>
          {item.result === "saved" ? (
            <p className="mt-2 flex items-center gap-2 text-[14.5px] font-medium text-heading tabular-nums max-lg:ps-[70px] lg:mt-0 lg:min-h-14 lg:justify-end">
              <CheckIcon size={16} className="text-mark" />
              <bdi>{product.variants.find((variant) => variant.id === item.variantId)?.label}</bdi> · {formatMad(itemLine(item).price, locale)} · {t("market.listing.inStock", { count: itemLine(item).stock })}
            </p>
          ) : (
            <div className="mt-3 min-w-0 lg:mt-0">
              <fieldset disabled={settled || state === "hidden"} className="grid min-w-0 grid-cols-2 gap-3 disabled:opacity-60 sm:grid-cols-4">
                <Field label={s.cols.size}>
                  {(ids) => (
                    <select {...ids} {...(state === "size" ? { "aria-invalid": true } : {})} value={item.variantId ?? ""} onChange={(event) => set({ variantId: event.target.value || null })} className={`${FIELD} px-3`}>
                      <option value="">–</option>
                      {product.variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {/* An option takes no <bdi>: "150 ml" kept in its order in Arabic. */}
                          {`\u2066${variant.label}\u2069`}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={s.cols.price}>{(ids) => <Amount ids={{ ...ids, ...(state === "price" ? { "aria-invalid": true } : {}) }} value={item.price} onChange={(price) => set({ price })} />}</Field>
                <Field label={s.cols.compareAtPrice}>
                  {(ids) => <Amount ids={{ ...ids, ...(state === "compare" ? { "aria-invalid": true } : {}) }} value={item.compareAtPrice} onChange={(compareAtPrice) => set({ compareAtPrice })} placeholder={t("market.listing.optional")} />}
                </Field>
                <Field label={s.cols.stock}>
                  {(ids) => <input {...ids} {...(state === "stock" ? { "aria-invalid": true as const } : {})} value={item.stock} onChange={(event) => set({ stock: event.target.value })} inputMode="numeric" autoComplete="off" maxLength={5} className={`${FIELD} tabular-nums`} />}
                </Field>
              </fieldset>
              {refusal || problem[state] ? (
                <p className="mt-2 text-[13.5px] font-medium text-danger">{refusal ?? problem[state]}</p>
              ) : (
                <p className="mt-2 text-[13.5px] text-foreground-muted tabular-nums">
                  {now?.active ? fill(s.now, { price: formatMad(now.price, locale), stock: now.stock }) : s.isNew}
                  {product.offer?.status === "paused" && ` · ${t("market.listing.state.paused")}`}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
});
