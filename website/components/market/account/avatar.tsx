import { UserIcon } from "@/components/icons";

/** The person's own photo, else their first letter, else the outline of a person. */
export function Avatar({ name, photo, size = 40 }: { name?: string | null; photo?: string | null; size?: number }) {
  const letter = name ? Array.from(name.trim())[0]?.toLocaleUpperCase() : null;
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-highlight font-semibold text-mark" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {photo ? (
        // Kept by the sign-in service, which sizes it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${photo}${photo.includes("?") ? "&" : "?"}width=${size * 2}&height=${size * 2}&fit=crop`} alt="" className="size-full object-cover" />
      ) : letter ? (
        letter
      ) : (
        <UserIcon size={Math.round(size * 0.5)} />
      )}
    </span>
  );
}
