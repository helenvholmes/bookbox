import Link from "next/link";
import { HomeScreenInstructions } from "@/components/HomeScreenHelp";

export const metadata = { title: "Add to home screen" };

/** How to add BookBox to the home screen, linked from the popup that offers it (and the same steps as in Settings). */
export default function HomeScreenPage() {
  return (
    <div className="max-w-xl space-y-6 pb-6">
      <Link href="/settings#home-screen" className="block w-fit text-muted hover:text-ink">
        ‹ Settings
      </Link>
      <header>
        <h1 className="display text-3xl">Add BookBox to your home screen</h1>
        <p className="mt-1 text-sm text-muted">
          It opens like an app: full screen, straight away, and even with no signal. Changes you make offline sync when you&rsquo;re back.
        </p>
      </header>
      <HomeScreenInstructions />
    </div>
  );
}
