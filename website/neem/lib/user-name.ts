// Copied from src/lib/user-name.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
/**
 * Apple's "Hide My Email" addresses (…@privaterelay.appleid.com) are random letters, not a name:
 * never show them as one.
 */
export function isPrivateRelayEmail(email: string | null | undefined) {
  return !!email && /@privaterelay\.appleid\.com$/i.test(email.trim());
}

type NamedUser = {
  firstName?: string | null;
  fullName?: string | null;
  username?: string | null;
  primaryEmailAddress?: { emailAddress: string } | null;
} | null | undefined;

/**
 * What to call the user: their first name, else full name or username, else the part of their
 * email before the @, unless it's an Apple relay address. Null when there's nothing to call them.
 */
export function displayFirstName(user: NamedUser) {
  const email = user?.primaryEmailAddress?.emailAddress;
  return (
    user?.firstName?.trim() ||
    user?.fullName?.trim() ||
    user?.username?.trim() ||
    (email && !isPrivateRelayEmail(email) ? email.split("@")[0] : null) ||
    null
  );
}

/** The user's full name, else what displayFirstName finds. */
export function displayFullName(user: NamedUser) {
  return user?.fullName?.trim() || displayFirstName(user);
}
