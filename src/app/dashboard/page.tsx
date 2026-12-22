import Link from 'next/link';
import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { CurrentBuild } from './components/CurrentBuild';
import { PopularBuildCard } from './components/PopularBuildCard';
import { getEditableBuild } from './builds/data';

export default async function Dashboard({ searchParams }: PageProps<'/dashboard'>) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');

  const { edit } = await searchParams;
  const build = edit === undefined ? null : await getEditableBuild(edit);
  if (edit !== undefined && !build) {
    return <p>This build is unavailable for editing. <Link className="text-primary underline" href="/dashboard/builds">My Builds</Link></p>;
  }

  return (
    <div className="flex min-w-0 flex-col justify-center gap-6 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1">
        <CurrentBuild key={build?.id ?? 'new'} build={build} />
      </div>
      <aside className="min-w-0 shrink-0 empty:hidden lg:sticky lg:top-6 lg:w-80">
        <PopularBuildCard />
      </aside>
    </div>
  );
}
