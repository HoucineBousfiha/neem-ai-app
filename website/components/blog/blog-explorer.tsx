"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { CloseIcon, SearchIcon } from "@/components/icons";
import { categories, getCategory } from "@/lib/blog/categories";
import type { CategoryId, PostSummary } from "@/lib/blog/types";

import { FeaturedPostCard, PostCard } from "./post-card";

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * The journal's index: search and topic chips filter the articles in place. The query and topic
 * are kept in the URL (?q=…&topic=…) so a filtered view can be shared; the page itself stays static.
 */
export function BlogExplorer({ posts }: { posts: PostSummary[] }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<CategoryId | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Restore a shared filter, then keep the URL in step.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("topic");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is only readable after hydration on a static page
    if (t && categories.some((c) => c.id === t)) setTopic(t as CategoryId);
    setQuery(params.get("q") ?? "");
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (topic) params.set("topic", topic);
    const search = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
  }, [query, topic]);

  // "/" focuses the search, as on most documentation sites.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(target.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    return posts
      .filter((p) => !topic || p.category === topic)
      .map((p) => {
        const title = normalize(p.title);
        const haystack = normalize([p.title, p.description, p.tags.join(" "), getCategory(p.category).label].join(" "));
        if (!terms.every((t) => haystack.includes(t))) return null;
        return { p, score: terms.filter((t) => title.includes(t)).length };
      })
      .filter((r): r is { p: PostSummary; score: number } => r !== null)
      .sort((a, b) => b.score - a.score)
      .map((r) => r.p);
  }, [posts, query, topic]);

  const filtering = query.trim() !== "" || topic !== null;
  const featured = filtering ? null : posts.find((p) => p.featured);
  const grid = featured ? results.filter((p) => p.slug !== featured.slug) : results;

  const reset = () => {
    setQuery("");
    setTopic(null);
  };

  return (
    <div>
      {/* Search and topics */}
      <div className="glass glass-sheen rounded-[28px] p-3 sm:p-4">
        <label className="relative block">
          <span className="sr-only">Search articles</span>
          <SearchIcon size={20} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-mark" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: retinol, dark spots, sunscreen…"
            className="h-14 w-full rounded-[20px] border border-line bg-surface/80 ps-12 pe-12 text-[15.5px] text-heading placeholder:text-foreground-subtle focus:border-mark/40 focus:outline-none dark:bg-surface/60 [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute end-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-foreground-muted hover:text-heading">
              <CloseIcon size={16} />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute end-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-line px-1.5 py-0.5 font-sans text-[12px] text-foreground-subtle sm:block">
              /
            </kbd>
          )}
        </label>

        <div role="group" aria-label="Filter by topic" className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <TopicChip active={topic === null} onClick={() => setTopic(null)} label="All topics" count={posts.length} />
          {categories.map((c) => (
            <TopicChip
              key={c.id}
              active={topic === c.id}
              onClick={() => setTopic(topic === c.id ? null : c.id)}
              label={c.label}
              count={posts.filter((p) => p.category === c.id).length}
            />
          ))}
        </div>
      </div>

      {featured && (
        <div className="mt-10">
          <FeaturedPostCard post={featured} />
        </div>
      )}

      <div className="mt-12 flex items-end justify-between gap-4">
        <h2 className="font-display text-[26px] leading-tight font-semibold text-heading sm:text-[30px]">
          {filtering ? (topic && !query.trim() ? getCategory(topic).label : "Results") : "Latest guides"}
        </h2>
        <p aria-live="polite" className="text-[13.5px] text-foreground-muted">
          {results.length} {results.length === 1 ? "article" : "articles"}
        </p>
      </div>
      {topic && !query.trim() && <p className="mt-2 max-w-[640px] text-[14.5px] leading-relaxed text-foreground-muted">{getCategory(topic).description}</p>}

      {grid.length > 0 ? (
        <ul className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {grid.map((post, i) => (
            <li key={post.slug}>
              <PostCard post={post} priority={i < 3} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-7 rounded-[26px] border border-dashed border-line px-6 py-14 text-center">
          <p className="font-display text-[22px] font-semibold text-heading">No articles match “{query.trim()}”</p>
          <p className="mt-2 text-[14.5px] text-foreground-muted">Try another word, such as an ingredient or a skin concern.</p>
          <button
            type="button"
            onClick={reset}
            className="glass-lite mt-6 inline-flex items-center rounded-full px-5 py-2.5 text-[13.5px] font-semibold text-heading">
            Show all articles
          </button>
        </div>
      )}
    </div>
  );
}

function TopicChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors duration-300 ${
        active ? "btn-primary" : "glass-lite text-foreground-muted hover:text-heading"
      }`}>
      {label}
      <span className={`text-[11.5px] tabular-nums ${active ? "opacity-80" : "text-foreground-subtle"}`}>{count}</span>
    </button>
  );
}
