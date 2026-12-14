export const revalidate = 0;

// https://tailwindcomponents.com/component/hoverable-table
import { Pagination, Title } from "@/components";

import { UsersTable } from "./ui/UsersTable";
import { isNumber } from "@/utils";
import { getPaginatedUsers } from "@/actions/users/getUser";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

interface Props {
  searchParams: Promise<{
    page?: string;
  }>;
}

export default async function AdminUsersPage(props: Props) {
  const searchParams = await props.searchParams;
  const page = isNumber(searchParams.page) ? parseInt(searchParams.page!) : 1;

  const response = await getPaginatedUsers({ page });
  // A session whose user no longer exists (e.g. after `yarn seed`) passes the
  // proxy, which only reads the JWT, but fails the action.
  if (!response.ok) redirect("/auth/login");
  const { data, total } = response.value!;
  const t = await getTranslations("admin.users");

  return (
    <>
      <Title title={t("title")} />

      <div className="mb-10">
        <UsersTable users={data} />

        <Pagination totalPages={total} />
      </div>
    </>
  );
}
