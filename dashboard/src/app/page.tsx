import { redirect } from "next/navigation";

export default function Home() {
  // Root redirects to login; auth middleware will handle routing
  redirect("/login");
}
