'use client';

import { Session } from 'next-auth';
import { usePathname } from 'next/navigation';
import { Button } from './button';
import Link from 'next/link';
import { logoutAction } from '@/app/login/actions';

interface IProps {
  session: Session | null
}
export function HeaderNav({ session }: IProps) {
  const pathname = usePathname();

  if (!session || !session.user) {
    return (
      <>
        {pathname !== '/login' && <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <Link href={session?.user ? '/dashboard' : '/'} className="rounded-sm text-lg font-semibold tracking-tight text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:text-xl">PC <span className="text-primary">Architect</span></Link>
          </div>
          <div className="flex shrink-0 gap-2">
            {[['/login', 'Log In'], ['/signup', 'Sign Up']].map(([href, label]) => (
              <Button key={href} nativeButton={false} render={<Link href={href} />} variant="secondary" size="sm"
                className="h-10 border border-accent bg-transparent px-2 text-foreground hover:bg-accent/10 active:bg-accent/15 focus-visible:border-accent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none min-[380px]:px-4">
                {label}
              </Button>
            ))}
          </div>
        </div>}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:gap-5">
      <div className="min-w-0">
        <Link href={session?.user ? '/dashboard' : '/'} className="rounded-sm text-lg font-semibold tracking-tight text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:text-xl">PC <span className="text-primary">Architect</span></Link>
      </div>
      <div className="order-last flex w-full flex-wrap justify-between gap-2 sm:order-none sm:ml-auto sm:w-auto sm:gap-5">
        {[['/dashboard', 'Builder'], ['/dashboard/builds', 'My Builds'], ['/dashboard/builds/explore', 'Explore Builds']].map(([href, label]) => (
          <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
            className="flex min-h-10 items-center border-b-2 border-transparent text-sm font-medium hover:text-accent focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:text-primary">
            {label}
          </Link>
        ))}
      </div>
      <div className="flex justify-end">
        <Button
          variant={'secondary'}
          size={'sm'}
          type={'button'}
          className="h-10 border border-accent bg-secondary px-4 text-foreground hover:bg-accent/10 hover:text-accent active:bg-accent/15 focus-visible:border-accent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          onClick={() => logoutAction()}
        >
          Sign Out
        </Button>
      </div>
    </div>
  );
}
