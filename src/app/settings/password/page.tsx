import { ChangePassword } from '../../../components/account/Settings';
import { RequireAuth } from '../../../components/layout/RequireAuth';

export default function Page() {
  return <RequireAuth title="Sign in to manage your password" sub="Create or change the password for this account."><ChangePassword /></RequireAuth>;
}
