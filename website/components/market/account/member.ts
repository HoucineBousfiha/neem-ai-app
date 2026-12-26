"use client";

import { displayFirstName, displayFullName, isPrivateRelayEmail } from "@neem/lib/user-name";
import { useUser } from "@clerk/nextjs";

import { useMarket } from "../context";

/** Who is signed in, as the app names them: never Apple's hidden address. */
export function useMember() {
  const { web } = useMarket();
  const { isLoaded, isSignedIn, user } = useUser();
  if (!isLoaded) return { status: "loading" as const };
  if (!isSignedIn) return { status: "guest" as const };
  const email = user.primaryEmailAddress?.emailAddress ?? null;
  return {
    status: "member" as const,
    user,
    name: displayFullName(user) ?? web("yourAccount"),
    firstName: displayFirstName(user),
    email: isPrivateRelayEmail(email) ? null : email,
    photo: user.hasImage ? user.imageUrl : null,
  };
}
