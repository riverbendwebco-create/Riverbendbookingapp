import * as AppleAuthentication from "expo-apple-authentication";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Field, Link, Muted, Notice, Screen } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useAction } from "@/lib/use-load";

export default function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [apple, setApple] = useState(false);
  const { busy, error, setError, run } = useAction();
  useEffect(() => void AppleAuthentication.isAvailableAsync().then(setApple, () => {}), []);

  const enter = async (path: string, body: unknown) => {
    const { membership } = await signIn(path, body);
    // The tabs change once they're in, so wait for that before opening one.
    setTimeout(() => router.replace(membership ? "/calendar" : "/"), 0);
  };
  const withApple = () =>
    run(async () => {
      let credential;
      try {
        credential = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      } catch (e) {
        if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return;
        throw e;
      }
      const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ");
      await enter("/auth/apple", { identityToken: credential.identityToken, fullName: name || null });
    });

  return (
    <Screen>
      <Muted>For business owners and their teams. Customers just need a phone number.</Muted>
      {apple && <AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE} cornerRadius={16} style={{ height: 56 }} onPress={withApple} />}
      <Field label="Email" value={email} onChangeText={(v) => { setEmail(v); setSent(false); }} autoComplete="email" textContentType="username" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" autoCapitalize="none" />
      {sent && !error && <Notice kind="ok">If {email.trim()} has an account, a link to choose a new password is on its way.</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      <Button title="Sign in" busy={busy} disabled={!email.trim() || !password} onPress={() => run(() => enter("/auth/login", { email, password }))} />
      <Link title="Forgot your password?" onPress={() => (email.trim() ? run(async () => { await api("/auth/forgot", "POST", { email }); setSent(true); }) : setError("Type your email above first."))} />
    </Screen>
  );
}
