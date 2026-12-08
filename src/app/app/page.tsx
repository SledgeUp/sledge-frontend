import type { Metadata } from "next";
import { ConsumerApp } from "../../features/consumer-app";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sledge · App" };
export default function AppPage() {
  return <ConsumerApp practiceEnabled={process.env.CONSUMER_ENVIRONMENT === "sandbox"} />;
}
