import { redirect } from "next/navigation";

/** The Manual flow lives at /manual; the root keeps old links working. */
export default function Home() {
  redirect("/manual");
}
