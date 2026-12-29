import * as AppleAuthentication from "expo-apple-authentication";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Field, Link, Muted, Notice, Screen, Title } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useAction } from "@/lib/use-load";

export default function SignIn() {
  const { signIn } = useSession();
  const [creating, setCreating] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [apple, setApple] = useState(false);
  const { busy, error, setError, run } = useAction();
  useEffect(() => void AppleAuthentication.isAvailableAsync().then(setApple, () => {}), []);

  const finish = async (path: string, body: unknown) => {
    await signIn(path, body);
    if (router.canGoBack()) router.back();
    else router.replace("/");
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
      await finish("/auth/apple", { identityToken: credential.identityToken, fullName: name || null });
    });

  return (
    <Screen>
      <Title>{creating ? "Create your account" : "Sign in"}</Title>
      {apple && <AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={8} style={{ height: 48 }} onPress={withApple} />}
      {creating && <Field label="Your name" value={fullName} onChangeText={setFullName} autoComplete="name" textContentType="name" />}
      <Field label="Email" value={email} onChangeText={(v) => { setEmail(v); setSent(false); }} autoComplete="email" textContentType="username" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={creating ? "new-password" : "current-password"} textContentType={creating ? "newPassword" : "password"} autoCapitalize="none" hint={creating ? "At least 10 characters" : undefined} />
      {sent && !error && <Notice kind="ok">If {email.trim()} has an account, a link to choose a new password is on its way.</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      <Button title={creating ? "Create account" : "Sign in"} busy={busy} disabled={!email.trim() || !password || (creating && !fullName.trim())} onPress={() => run(() => finish(creating ? "/auth/signup" : "/auth/login", { email, password, ...(creating && { fullName }) }))} />
      <View>
        <Link title={creating ? "I already have an account" : "Create an account"} onPress={() => { setCreating(!creating); setError(null); }} />
        {!creating && <Link title="Forgot your password?" onPress={() => (email.trim() ? run(async () => { await api("/auth/forgot", "POST", { email }); setSent(true); }) : setError("Type your email above first."))} />}
      </View>
      <Muted>Work at a shop that uses Rivbend? Sign in with the same account to see its calendar here.</Muted>
    </Screen>
  );
}
