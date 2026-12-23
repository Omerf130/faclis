import { requireCurrentUser } from "@/lib/auth/current-user";
import { SettingsView } from "@/components/settings/SettingsView";

export default async function SettingsPage() {
  const user = await requireCurrentUser();
  return (
    <SettingsView
      username={user.username}
      firstName={user.firstName}
      lastName={user.lastName}
    />
  );
}