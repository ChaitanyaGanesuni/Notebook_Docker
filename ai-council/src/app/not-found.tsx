import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="font-serif text-3xl">This page does not exist</h1>
      <p className="mt-2 mb-6 text-soft">The meeting may have been deleted.</p>
      <ButtonLink href="/history">Open history</ButtonLink>
    </div>
  );
}
