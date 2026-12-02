import { redirect } from "next/navigation";

/** The waiting-queue dashboard (WP-0118) only listed review queues, which are hidden now (WP-0125):
 *  staff land on the asset register instead. */
export default function AdminHome() {
  redirect("/admin/register");
}
