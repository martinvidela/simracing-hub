import { Suspense } from "react";
import { AuthGate, AuthSkeleton } from "@/components/auth/auth-gate";

export default function RegisterPage(props: PageProps<"/register">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <Suspense fallback={<AuthSkeleton />}>
        <AuthGate
          searchParamsPromise={props.searchParams}
          defaultMode="register"
        />
      </Suspense>
    </main>
  );
}
