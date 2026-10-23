import { Fragment } from "react";

type Render = (children: React.ReactNode) => React.ReactNode;

/**
 * Text with a few tags from the dictionaries: <name>…</name> wraps a part (a link, bold), and
 * <name/> stands alone (an email address). Each name is drawn by `tags`; text outside stays as is.
 */
export function Rich({ text, tags }: { text: string; tags: Record<string, Render | React.ReactNode> }) {
  const parts: React.ReactNode[] = [];
  const pattern = /<(\w+)\/>|<(\w+)>([\s\S]*?)<\/\2>/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const [, single, name, inner] = match;
    const tag = tags[single ?? name];
    parts.push(
      <Fragment key={match.index}>{typeof tag === "function" ? (tag as Render)(inner) : (tag ?? inner)}</Fragment>,
    );
    last = pattern.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
