import { Redirect } from "expo-router";

// Google/Apple sign-in returns to neemaiapp://sso-callback. useSSO() already finished the sign-in,
// so if the router receives the link (mainly on Android), send it to the first allowed screen.
export default function SSOCallback() {
  return <Redirect href="/" />;
}
