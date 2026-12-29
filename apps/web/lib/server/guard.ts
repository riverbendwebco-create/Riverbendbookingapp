import "server-only";
import { notFound, redirect } from "next/navigation";
import { currentMembership, currentUser } from "./session";

export async function requireMember() {
  if (!(await currentUser())) redirect("/login?next=/dashboard");
  const member = await currentMembership();
  if (!member) redirect("/onboarding");
  return member;
}
export async function requireOwner() {
  const member = await requireMember();
  if (member.role !== "owner") redirect("/dashboard");
  return member;
}
export async function requireAdmin() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "super_admin") notFound();
  return user;
}
