import { Suspense } from "react";
import { AuthGate, AuthSkeleton } from "@/components/auth/auth-gate";

export default function RegisterPage(props: PageProps<"/register">) {
  return (
    <main className="flex flex-1 items-center justify-center px-3.5 py-6 sm:px-6 sm:py-10">
      <Suspense fallback={<AuthSkeleton />}>
        <AuthGate
          searchParamsPromise={props.searchParams}
          defaultMode="register"
        />
      </Suspense>
    </main>
  );
}
