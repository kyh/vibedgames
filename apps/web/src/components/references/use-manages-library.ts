import { useAccount } from "#/lib/use-account.ts";

/** Whether `?manage=true` shows the admin's list: to anyone but an admin it is the library as usual. */
export const useManagesLibrary = (manage: true | undefined) => {
  const account = useAccount();

  return manage === true && account.status === "signed-in" && account.user.isAdmin;
};
